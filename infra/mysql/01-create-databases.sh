# The MySQL entrypoint sources this file while initializing an empty data volume.
for service in catalog inventory orders payments; do
    key="QUICKDROP_${service^^}_DB_PASSWORD"
    password="${!key}"
    if [[ ! "$password" =~ ^[[:xdigit:]]{32,}$ ]]; then
        mysql_error "$key must contain at least 32 hexadecimal characters"
    fi
    docker_process_sql <<SQL
CREATE DATABASE quickdrop_${service};
CREATE USER 'quickdrop_${service}'@'%' IDENTIFIED BY '${password}';
GRANT ALL PRIVILEGES ON quickdrop_${service}.* TO 'quickdrop_${service}'@'%';
SQL
done
unset service key password
