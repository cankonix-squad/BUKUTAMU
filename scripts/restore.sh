#!/usr/bin/env bash
# Memulihkan backup buatan scripts/backup.sh. MENIMPA database dan foto yang ada.
#
# Pemakaian:  scripts/restore.sh /path/backups/harian/20261202-013000
# Variabel DB_CONTAINER, FOTO_VOLUME, BACKEND_CONTAINER sama seperti backup.sh.
# Pastikan shared/.env berisi NIK_ENC_KEY dan NIK_HASH_KEY yang sama dengan saat backup dibuat.
set -Eeuo pipefail

sumber=${1:?folder backup wajib diisi}
DB_CONTAINER=${DB_CONTAINER:-bukutamu-db-1}
FOTO_VOLUME=${FOTO_VOLUME:-bukutamu_foto}
BACKEND_CONTAINER=${BACKEND_CONTAINER:-bukutamu-backend-1}

(cd "$sumber" && sha256sum -c SHA256SUMS)
read -r -p "Database dan foto saat ini akan DITIMPA dengan backup $sumber. Ketik PULIHKAN untuk lanjut: " jawab
[[ "$jawab" == "PULIHKAN" ]] || { echo "Dibatalkan."; exit 1; }

docker stop "$BACKEND_CONTAINER"
trap 'docker start "$BACKEND_CONTAINER" >/dev/null' EXIT

docker exec -i "$DB_CONTAINER" pg_restore -U bukutamu -d bukutamu --clean --if-exists --no-owner --single-transaction < "$sumber/db.dump"
docker run --rm -i -v "$FOTO_VOLUME":/data alpine sh -c 'find /data -mindepth 1 -delete && tar -C /data -xzf -' < "$sumber/foto.tar.gz"
echo "Pemulihan selesai; backend dijalankan kembali."
