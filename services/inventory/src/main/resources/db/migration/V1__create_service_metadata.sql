CREATE TABLE IF NOT EXISTS service_metadata (
    metadata_key VARCHAR(100) NOT NULL PRIMARY KEY,
    metadata_value VARCHAR(500) NOT NULL
);

INSERT INTO service_metadata (metadata_key, metadata_value)
VALUES ('service_name', 'quickdrop-inventory')
ON DUPLICATE KEY UPDATE metadata_value = VALUES(metadata_value);
