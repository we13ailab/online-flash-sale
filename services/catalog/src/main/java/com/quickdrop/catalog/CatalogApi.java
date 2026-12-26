package com.quickdrop.catalog;

import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api")
class CatalogApi {
    private final JdbcTemplate jdbc;
    private final RestClient inventory;

    CatalogApi(JdbcTemplate jdbc,
               @org.springframework.beans.factory.annotation.Value("${INVENTORY_URL:http://localhost:8082}") String inventoryUrl) {
        this.jdbc = jdbc;
        this.inventory = RestClient.builder().baseUrl(inventoryUrl).build();
    }

    @GetMapping("/sales/current")
    List<Product> products() {
        List<InventoryOffer> offers = inventory.get().uri("/internal/inventory/offers").retrieve()
                .body(new org.springframework.core.ParameterizedTypeReference<>() {});
        return offers == null ? List.of() : offers.stream().map(this::present).toList();
    }

    @GetMapping("/products/{sku}")
    Product product(@PathVariable("sku") String sku) {
        InventoryOffer offer;
        try {
            offer = inventory.get().uri("/internal/inventory/offers/{sku}", sku).retrieve()
                    .body(InventoryOffer.class);
        } catch (HttpClientErrorException.NotFound missing) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown product", missing);
        }
        if (offer == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return present(offer);
    }

    private Product present(InventoryOffer offer) {
        List<Details> details = jdbc.query("SELECT name, category, description, image_path FROM catalog_product WHERE sku=?",
                (rs, row) -> new Details(rs.getString("name"), rs.getString("category"),
                        rs.getString("description"), rs.getString("image_path")), offer.sku());
        if (details.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        Details item = details.getFirst();
        String state = offer.available() == 0 ? "SOLD_OUT" :
                offer.serverTime().isBefore(offer.startsAt()) ? "SCHEDULED" :
                offer.serverTime().isBefore(offer.endsAt()) ? "LIVE" : "ENDED";
        return new Product(offer.saleId(), offer.sku(), item.name(), item.category(), item.description(), item.imagePath(),
                offer.priceMinor(), offer.available(), offer.startsAt(), offer.endsAt(), offer.serverTime(), state);
    }

    record Details(String name, String category, String description, String imagePath) {}
    record InventoryOffer(String saleId, String sku, int initial, int available, int held, int committed,
                          Instant startsAt, Instant endsAt, long priceMinor, Instant serverTime) {}
    record Product(String saleId, String sku, String name, String category, String description, String imagePath,
                   long priceMinor, int estimatedAvailability, Instant startsAt, Instant endsAt,
                   Instant serverTime, String state) {}
}
