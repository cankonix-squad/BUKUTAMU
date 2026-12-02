#!/usr/bin/env bash
# Backup harian Buku Tamu: database (pg_dump) + volume foto, dengan rotasi dan salinan offsite opsional.
#
# Pemakaian (di server):   scripts/backup.sh
# Jadwal harian 01:30:     30 1 * * * /path/scripts/backup.sh >> /var/log/bukutamu-backup.log 2>&1
#
# Variabel (bawaan sesuai docker-compose.prod.yml):
#   BACKUP_DIR        folder tujuan                 (/root/cankonix-node/apps/bukutamu/backups/harian)
#   BACKUP_KEEP_DAYS  lama backup lokal disimpan    (14)
#   DB_CONTAINER      kontainer PostgreSQL          (bukutamu-db-1)
#   FOTO_VOLUME       volume docker foto            (bukutamu_foto)
#   BACKUP_REMOTE     tujuan rsync offsite, mis. backup@10.0.0.5:/srv/bukutamu (kosong = tidak dikirim)
#
# PENTING: backup ini TIDAK berisi NIK_ENC_KEY dan NIK_HASH_KEY. Simpan salinan kunci tersebut
# terpisah (mis. brankas/USB terenkripsi milik Dinas). Tanpa kunci, NIK di backup tidak bisa dibaca.
set -Eeuo pipefail
umask 077

BACKUP_DIR=${BACKUP_DIR:-/root/cankonix-node/apps/bukutamu/backups/harian}
BACKUP_KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
DB_CONTAINER=${DB_CONTAINER:-bukutamu-db-1}
FOTO_VOLUME=${FOTO_VOLUME:-bukutamu_foto}
BACKUP_REMOTE=${BACKUP_REMOTE:-}

stamp=$(date +%Y%m%d-%H%M%S)
tujuan="$BACKUP_DIR/$stamp"
mkdir -p "$tujuan"
trap 'echo "[$(date -Is)] BACKUP GAGAL" >&2; rm -rf "$tujuan"' ERR

echo "[$(date -Is)] backup database dari $DB_CONTAINER"
docker exec "$DB_CONTAINER" pg_dump -U bukutamu -d bukutamu -Fc > "$tujuan/db.dump"
# Pastikan dump bisa dibaca kembali (bukan file rusak/terpotong).
docker exec -i "$DB_CONTAINER" pg_restore --list < "$tujuan/db.dump" > /dev/null

echo "[$(date -Is)] backup foto dari volume $FOTO_VOLUME"
docker run --rm -v "$FOTO_VOLUME":/data:ro alpine tar -C /data -czf - . > "$tujuan/foto.tar.gz"
gzip -t "$tujuan/foto.tar.gz"

(cd "$tujuan" && sha256sum db.dump foto.tar.gz > SHA256SUMS)
echo "[$(date -Is)] selesai: $tujuan ($(du -sh "$tujuan" | cut -f1))"

# Rotasi: hapus backup lokal yang lebih lama dari BACKUP_KEEP_DAYS.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +"$BACKUP_KEEP_DAYS" -exec rm -rf {} +

if [[ -n "$BACKUP_REMOTE" ]]; then
  echo "[$(date -Is)] kirim ke $BACKUP_REMOTE"
  rsync -a --delete "$BACKUP_DIR/" "$BACKUP_REMOTE/"
fi
