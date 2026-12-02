"""Backup harian DB bmonitor: mysqldump di dalam container -> .sql.gz di luar repo.

Password root dibaca dari C:/CApstone/.env dan dikirim lewat stdin (tidak masuk argumen proses).
Env container tidak dipakai: basi setelah docker/ops/rotate-secrets.sh.
Pakai:  python scripts/backup_db.py            (backup + pruning)
        python scripts/backup_db.py --verify   (backup + uji restore ke DB sementara)
ponytail: satu salinan lokal di laptop yang sama; salin folder ke disk/cloud lain untuk tahan kerusakan disk.
"""
import gzip, os, re, shutil, subprocess, sys, time
from pathlib import Path

CONTAINER = 'bmonitor-mysql'
ENV = Path(os.environ.get('BMON_ENV_FILE', 'C:/CApstone/.env'))
DEST = Path(os.environ.get('BMON_BACKUP_DIR', 'C:/CApstone-backups'))
KEEP = int(os.environ.get('BMON_BACKUP_KEEP', '14'))
MIN_BYTES = 2000  # dump valid selalu lebih besar (skema 13 tabel)

def env(key):
    vals = re.findall(rf'^{key}=(.*)$', ENV.read_text(encoding='utf-8'), re.M)
    if not vals:
        sys.exit(f'{key} tidak ada di {ENV}')
    return vals[-1].strip().strip('"\'')

ROOT_PW = env('MYSQL_ROOT_PASSWORD')
DB = env('MYSQL_DATABASE')
# Baris pertama stdin = password; sisanya diteruskan ke perintah.
WRAP = 'read -r MYSQL_PWD; export MYSQL_PWD; '

def docker_sh(cmd, stdin=b'', stdout=subprocess.PIPE):
    return subprocess.run(['docker', 'exec', '-i', CONTAINER, 'sh', '-c', WRAP + cmd],
                          input=ROOT_PW.encode() + b'\n' + stdin, stdout=stdout, stderr=subprocess.PIPE)

def backup():
    DEST.mkdir(parents=True, exist_ok=True)
    name = DEST / f"bmonitor-{time.strftime('%Y%m%d-%H%M%S')}.sql.gz"
    part = name.with_suffix('.part')
    r = docker_sh(f'mysqldump -uroot --single-transaction --routines --triggers --no-tablespaces --databases {DB}')
    if r.returncode != 0:
        sys.exit('mysqldump gagal (container mati atau password salah?)')
    with open(part, 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb') as gz:
        gz.write(r.stdout)
    if len(r.stdout) < MIN_BYTES or b'Dump completed' not in r.stdout[-300:]:
        part.unlink(missing_ok=True)
        sys.exit('dump tidak lengkap, file dibuang')
    part.replace(name)
    for old in sorted(DEST.glob('bmonitor-*.sql.gz'))[:-KEEP]:
        old.unlink()
    print(f'OK {name} {name.stat().st_size} bytes, {len(list(DEST.glob("bmonitor-*.sql.gz")))} file disimpan')
    return name

def count(sql):
    return docker_sh(f'mysql -uroot -N -e "{sql}" 2>/dev/null').stdout.decode().strip()

def verify(name):
    """Restore ke DB sementara, bandingkan jumlah tabel dan baris, lalu hapus DB sementara."""
    tmp = 'zz_restore_test'
    sql = gzip.open(name, 'rb').read().decode('utf-8', 'replace').replace(f'`{DB}`', f'`{tmp}`')
    try:
        count(f'DROP DATABASE IF EXISTS {tmp}')
        if docker_sh('mysql -uroot', stdin=sql.encode()).returncode:
            sys.exit('restore gagal')
        t = lambda d: count(f"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='{d}'")
        a, b = t(DB), t(tmp)
        print(f'verify: tabel asli={a} restore={b}; sensor_data asli={count(f"SELECT COUNT(*) FROM {DB}.sensor_data")} '
              f'restore={count(f"SELECT COUNT(*) FROM {tmp}.sensor_data")}')
        if a != b:
            sys.exit('VERIFY GAGAL: jumlah tabel beda')
    finally:
        count(f'DROP DATABASE IF EXISTS {tmp}')
        print('DB sementara sisa:', count(f"SHOW DATABASES LIKE '{tmp}'") or 'tidak ada')

if __name__ == '__main__':
    f = backup()
    if '--verify' in sys.argv:
        verify(f)
