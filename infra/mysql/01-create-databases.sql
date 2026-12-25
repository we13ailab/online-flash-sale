CREATE DATABASE IF NOT EXISTS quickdrop_catalog;
CREATE DATABASE IF NOT EXISTS quickdrop_inventory;
CREATE DATABASE IF NOT EXISTS quickdrop_orders;
CREATE DATABASE IF NOT EXISTS quickdrop_payments;
GRANT ALL PRIVILEGES ON quickdrop_catalog.* TO 'quickdrop'@'%';
GRANT ALL PRIVILEGES ON quickdrop_inventory.* TO 'quickdrop'@'%';
GRANT ALL PRIVILEGES ON quickdrop_orders.* TO 'quickdrop'@'%';
GRANT ALL PRIVILEGES ON quickdrop_payments.* TO 'quickdrop'@'%';
FLUSH PRIVILEGES;
