package com.quickdrop.inventory;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/internal/inventory")
class InventoryApi {
    private final JdbcTemplate jdbc;

    InventoryApi(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/offers")
    List<Offer> offers() {
        return jdbc.query("SELECT sale_id, sku, initial_quantity, available_quantity, held_quantity, committed_quantity, " +
                        "sale_starts_at, sale_ends_at, unit_price_minor, UTC_TIMESTAMP(6) AS server_time FROM sale_sku ORDER BY sku",
                (rs, row) -> new Offer(rs.getString("sale_id"), rs.getString("sku"), rs.getInt("initial_quantity"),
                        rs.getInt("available_quantity"), rs.getInt("held_quantity"), rs.getInt("committed_quantity"),
                        rs.getTimestamp("sale_starts_at").toInstant(), rs.getTimestamp("sale_ends_at").toInstant(),
                        rs.getLong("unit_price_minor"), rs.getTimestamp("server_time").toInstant()));
    }

    @GetMapping("/offers/{sku}")
    Offer offer(@PathVariable("sku") String sku) {
        return jdbc.query("SELECT sale_id, sku, initial_quantity, available_quantity, held_quantity, committed_quantity, " +
                        "sale_starts_at, sale_ends_at, unit_price_minor, UTC_TIMESTAMP(6) AS server_time FROM sale_sku WHERE sku = ?",
                (rs, row) -> new Offer(rs.getString("sale_id"), rs.getString("sku"), rs.getInt("initial_quantity"),
                        rs.getInt("available_quantity"), rs.getInt("held_quantity"), rs.getInt("committed_quantity"),
                        rs.getTimestamp("sale_starts_at").toInstant(), rs.getTimestamp("sale_ends_at").toInstant(),
                        rs.getLong("unit_price_minor"), rs.getTimestamp("server_time").toInstant()), sku).stream()
                .findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping("/reservations")
    @Transactional
    Reservation reserve(@RequestHeader("Idempotency-Key") String operationId, @RequestBody ReserveRequest request) {
        validateId(operationId, "operation ID");
        validateId(request.saleId(), "sale ID");
        validateId(request.sku(), "SKU");
        validateId(request.buyerId(), "buyer ID");
        validateId(request.reservationId(), "reservation ID");
        String fingerprint = fingerprint(request.saleId() + "\n" + request.sku() + "\n" + request.buyerId() + "\n" + request.reservationId());

        List<Reservation> replay = findOperation(operationId);
        if (!replay.isEmpty()) {
            Reservation prior = replay.getFirst();
            if (!prior.requestFingerprint().equals(fingerprint)) throw conflict("Idempotency key reused with different input");
            return prior;
        }

        List<Offer> offers = jdbc.query("SELECT sale_id, sku, initial_quantity, available_quantity, held_quantity, committed_quantity, " +
                        "sale_starts_at, sale_ends_at, unit_price_minor, UTC_TIMESTAMP(6) AS server_time FROM sale_sku WHERE sale_id=? AND sku=? FOR UPDATE",
                (rs, row) -> new Offer(rs.getString("sale_id"), rs.getString("sku"), rs.getInt("initial_quantity"),
                        rs.getInt("available_quantity"), rs.getInt("held_quantity"), rs.getInt("committed_quantity"),
                        rs.getTimestamp("sale_starts_at").toInstant(), rs.getTimestamp("sale_ends_at").toInstant(),
                        rs.getLong("unit_price_minor"), rs.getTimestamp("server_time").toInstant()), request.saleId(), request.sku());
        if (offers.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        Offer offer = offers.getFirst();
        if (offer.serverTime().isBefore(offer.startsAt()) || !offer.serverTime().isBefore(offer.endsAt())) {
            throw conflict("Sale is not live");
        }
        if (offer.available() < 1) throw new ResponseStatusException(HttpStatus.GONE, "Sold out");
        Integer existingId = jdbc.queryForObject("SELECT COUNT(*) FROM inventory_reservation WHERE reservation_id=?", Integer.class, request.reservationId());
        if (existingId != null && existingId > 0) throw conflict("Reservation ID already exists");
        Integer active = jdbc.queryForObject("SELECT COUNT(*) FROM inventory_reservation WHERE sale_id=? AND sku=? AND buyer_id=? AND state IN ('HELD','COMMITTED')", Integer.class, request.saleId(), request.sku(), request.buyerId());
        if (active != null && active > 0) throw conflict("Buyer already has an active reservation");
        String reservationId = request.reservationId();
        Instant now = offer.serverTime();
        Instant deadline = now.plusSeconds(300);
        jdbc.update("UPDATE sale_sku SET available_quantity=available_quantity-1, held_quantity=held_quantity+1 WHERE sale_id=? AND sku=? AND available_quantity>0",
                request.saleId(), request.sku());
        jdbc.update("INSERT INTO inventory_reservation (reservation_id,sale_id,sku,buyer_id,operation_id,request_fingerprint,state,price_minor,created_at,expires_at,updated_at) VALUES (?,?,?,?,?,?,'HELD',?,?,?,?)",
                reservationId, request.saleId(), request.sku(), request.buyerId(), operationId, fingerprint,
                offer.priceMinor(), Timestamp.from(now), Timestamp.from(deadline), Timestamp.from(now));
        jdbc.update("INSERT INTO inventory_operation (operation_id,operation_type,request_fingerprint,reservation_id,outcome,price_minor,expires_at,created_at) VALUES (?,'RESERVE',?,?, 'HELD',?,?,?)",
                operationId, fingerprint, reservationId, offer.priceMinor(), Timestamp.from(deadline), Timestamp.from(now));
        return new Reservation(reservationId, request.saleId(), request.sku(), request.buyerId(), operationId, fingerprint,
                "HELD", offer.priceMinor(), now, deadline);
    }

    @PostMapping("/reservations/{id}/commit")
    @Transactional
    Reservation commit(@PathVariable("id") String id, @RequestHeader("Idempotency-Key") String operationId) {
        return transition(id, operationId, "COMMIT", "COMMITTED");
    }

    @PostMapping("/reservations/{id}/release")
    @Transactional
    Reservation release(@PathVariable("id") String id, @RequestHeader("Idempotency-Key") String operationId) {
        return transition(id, operationId, "RELEASE", "RELEASED");
    }

    @GetMapping("/reservations/{id}")
    Reservation reservation(@PathVariable("id") String id) {
        return jdbc.query("SELECT reservation_id,sale_id,sku,buyer_id,operation_id,request_fingerprint,state,price_minor,created_at,expires_at FROM inventory_reservation WHERE reservation_id=?",
                (rs, row) -> new Reservation(rs.getString("reservation_id"), rs.getString("sale_id"), rs.getString("sku"),
                        rs.getString("buyer_id"), rs.getString("operation_id"), rs.getString("request_fingerprint"), rs.getString("state"),
                        rs.getLong("price_minor"), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant()), id)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @GetMapping("/overdue")
    List<Reservation> overdue() {
        return jdbc.query("SELECT reservation_id,sale_id,sku,buyer_id,operation_id,request_fingerprint,state,price_minor,created_at,expires_at FROM inventory_reservation " +
                        "WHERE state='HELD' AND expires_at <= UTC_TIMESTAMP(6) ORDER BY expires_at LIMIT 100",
                (rs, row) -> new Reservation(rs.getString("reservation_id"), rs.getString("sale_id"), rs.getString("sku"),
                        rs.getString("buyer_id"), rs.getString("operation_id"), rs.getString("request_fingerprint"), rs.getString("state"),
                        rs.getLong("price_minor"), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant()));
    }

    private Reservation transition(String id, String operationId, String type, String target) {
        validateId(operationId, "operation ID");
        validateId(id, "reservation ID");
        List<Map<String, Object>> identity = jdbc.queryForList("SELECT sale_id,sku FROM inventory_reservation WHERE reservation_id=?", id);
        if (identity.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        jdbc.queryForObject("SELECT initial_quantity FROM sale_sku WHERE sale_id=? AND sku=? FOR UPDATE", Integer.class,
                identity.getFirst().get("sale_id"), identity.getFirst().get("sku"));
        List<Reservation> found = jdbc.query("SELECT reservation_id,sale_id,sku,buyer_id,operation_id,request_fingerprint,state,price_minor,created_at,expires_at FROM inventory_reservation WHERE reservation_id=? FOR UPDATE",
                (rs, row) -> new Reservation(rs.getString("reservation_id"), rs.getString("sale_id"), rs.getString("sku"),
                        rs.getString("buyer_id"), rs.getString("operation_id"), rs.getString("request_fingerprint"), rs.getString("state"),
                        rs.getLong("price_minor"), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant()), id);
        if (found.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        Reservation reservation = found.getFirst();
        String operationFingerprint = fingerprint(type + "\n" + id);
        List<Reservation> replay = findOperation(operationId);
        if (!replay.isEmpty()) {
            if (!replay.getFirst().requestFingerprint().equals(operationFingerprint)) throw conflict("Idempotency key reused with different input");
            return replay.getFirst();
        }
        if (reservation.state().equals(target)) return reservation;
        if (!reservation.state().equals("HELD")) throw conflict("Reservation is already " + reservation.state());
        if (type.equals("COMMIT") && jdbc.queryForObject("SELECT UTC_TIMESTAMP(6)", Timestamp.class).toInstant().compareTo(reservation.expiresAt()) >= 0) throw conflict("Reservation expired");
        String column = target.equals("COMMITTED") ? "committed_quantity" : "available_quantity";
        jdbc.update("UPDATE sale_sku SET held_quantity=held_quantity-1, " + column + "=" + column + "+1 WHERE sale_id=? AND sku=? AND held_quantity>0",
                reservation.saleId(), reservation.sku());
        jdbc.update("UPDATE inventory_reservation SET state=?,updated_at=UTC_TIMESTAMP(6) WHERE reservation_id=?", target, id);
        jdbc.update("INSERT INTO inventory_operation (operation_id,operation_type,request_fingerprint,reservation_id,outcome,price_minor,expires_at,created_at) VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",
                operationId, type, operationFingerprint, id, target, reservation.priceMinor(), Timestamp.from(reservation.expiresAt()));
        return new Reservation(reservation.reservationId(), reservation.saleId(), reservation.sku(), reservation.buyerId(),
                reservation.operationId(), reservation.requestFingerprint(), target, reservation.priceMinor(), reservation.createdAt(), reservation.expiresAt());
    }

    private List<Reservation> findOperation(String operationId) {
        return jdbc.query("SELECT r.reservation_id,r.sale_id,r.sku,r.buyer_id,r.operation_id,o.request_fingerprint,o.outcome AS state,o.price_minor,r.created_at,o.expires_at " +
                        "FROM inventory_operation o JOIN inventory_reservation r ON r.reservation_id=o.reservation_id WHERE o.operation_id=?",
                (rs, row) -> new Reservation(rs.getString("reservation_id"), rs.getString("sale_id"), rs.getString("sku"),
                        rs.getString("buyer_id"), rs.getString("operation_id"), rs.getString("request_fingerprint"), rs.getString("state"),
                        rs.getLong("price_minor"), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant()), operationId);
    }

    private static void validateId(String value, String name) {
        if (value == null || !value.matches("[A-Za-z0-9_-]{1,128}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid " + name);
    }

    private static ResponseStatusException conflict(String reason) {
        return new ResponseStatusException(HttpStatus.CONFLICT, reason);
    }

    private static String fingerprint(String input) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    record ReserveRequest(String reservationId, String saleId, String sku, String buyerId) {}
    record Offer(String saleId, String sku, int initial, int available, int held, int committed,
                 Instant startsAt, Instant endsAt, long priceMinor, Instant serverTime) {}
    record Reservation(String reservationId, String saleId, String sku, String buyerId, String operationId,
                       String requestFingerprint, String state, long priceMinor, Instant createdAt, Instant expiresAt) {}
}
