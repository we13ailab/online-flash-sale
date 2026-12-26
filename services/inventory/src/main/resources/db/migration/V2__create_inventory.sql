CREATE TABLE sale_sku (
    sale_id VARCHAR(64) NOT NULL,
    sku VARCHAR(64) NOT NULL,
    initial_quantity INT NOT NULL,
    available_quantity INT NOT NULL,
    held_quantity INT NOT NULL DEFAULT 0,
    committed_quantity INT NOT NULL DEFAULT 0,
    sale_starts_at TIMESTAMP(6) NOT NULL,
    sale_ends_at TIMESTAMP(6) NOT NULL,
    unit_price_minor BIGINT NOT NULL,
    PRIMARY KEY (sale_id, sku),
    CONSTRAINT chk_sale_sku_quantities CHECK (initial_quantity >= 0 AND available_quantity >= 0 AND held_quantity >= 0 AND committed_quantity >= 0 AND initial_quantity = available_quantity + held_quantity + committed_quantity),
    CONSTRAINT chk_sale_sku_window CHECK (sale_ends_at > sale_starts_at),
    CONSTRAINT chk_sale_sku_price CHECK (unit_price_minor >= 0)
);

CREATE TABLE inventory_reservation (
    reservation_id VARCHAR(64) NOT NULL PRIMARY KEY,
    sale_id VARCHAR(64) NOT NULL,
    sku VARCHAR(64) NOT NULL,
    buyer_id VARCHAR(128) NOT NULL,
    operation_id VARCHAR(128) NOT NULL,
    request_fingerprint CHAR(64) NOT NULL,
    state VARCHAR(16) NOT NULL,
    price_minor BIGINT NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    expires_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT fk_reservation_sale_sku FOREIGN KEY (sale_id, sku) REFERENCES sale_sku (sale_id, sku),
    CONSTRAINT uq_reservation_operation UNIQUE (operation_id),
    active_buyer_id VARCHAR(128) GENERATED ALWAYS AS (CASE WHEN state IN ('HELD', 'COMMITTED') THEN buyer_id ELSE NULL END) STORED,
    CONSTRAINT uq_reservation_active_buyer UNIQUE (sale_id, sku, active_buyer_id),
    INDEX ix_reservation_expiry (state, expires_at)
);

CREATE TABLE inventory_operation (
    operation_id VARCHAR(128) NOT NULL PRIMARY KEY,
    operation_type VARCHAR(16) NOT NULL,
    request_fingerprint CHAR(64) NOT NULL,
    reservation_id VARCHAR(64) NOT NULL,
    outcome VARCHAR(32) NOT NULL,
    price_minor BIGINT NOT NULL,
    expires_at TIMESTAMP(6) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL
);

INSERT INTO sale_sku (sale_id, sku, initial_quantity, available_quantity, held_quantity, committed_quantity,
                      sale_starts_at, sale_ends_at, unit_price_minor)
VALUES ('flash-drop', 'headphones', 50, 50, 0, 0,
        UTC_TIMESTAMP(6) - INTERVAL 1 HOUR, UTC_TIMESTAMP(6) + INTERVAL 2 HOUR, 249900),
       ('flash-drop', 'watch', 30, 30, 0, 0,
        UTC_TIMESTAMP(6) - INTERVAL 1 HOUR, UTC_TIMESTAMP(6) + INTERVAL 2 HOUR, 179900),
       ('flash-drop', 'speaker', 40, 40, 0, 0,
        UTC_TIMESTAMP(6) - INTERVAL 1 HOUR, UTC_TIMESTAMP(6) + INTERVAL 2 HOUR, 119900),
       ('flash-drop', 'lamp', 20, 20, 0, 0,
        UTC_TIMESTAMP(6) - INTERVAL 1 HOUR, UTC_TIMESTAMP(6) + INTERVAL 2 HOUR, 89900);
