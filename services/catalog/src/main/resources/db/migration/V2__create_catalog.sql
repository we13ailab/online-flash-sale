CREATE TABLE catalog_product (
    sku VARCHAR(64) NOT NULL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(80) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    image_path VARCHAR(255) NOT NULL
);

INSERT INTO catalog_product (sku, name, category, description, image_path) VALUES
('headphones', 'Studio ANC Headphones', 'Audio', 'Wireless over-ear headphones with active noise cancellation and a soft-touch finish.', '/images/headphones.webp'),
('watch', 'Pulse Smartwatch', 'Wearables', 'A lightweight everyday smartwatch with activity tracking and a charcoal strap.', '/images/watch.webp'),
('speaker', 'Roam Bluetooth Speaker', 'Audio', 'Compact portable sound with wireless pairing and a woven charcoal exterior.', '/images/speaker.webp'),
('lamp', 'Halo Desk Lamp', 'Home', 'A warm, soft-glow task lamp with a compact powder-coated base.', '/images/lamp.webp');
