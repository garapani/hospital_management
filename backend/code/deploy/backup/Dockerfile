FROM postgres:16

RUN apt-get update \
    && apt-get install -y --no-install-recommends awscli \
    && rm -rf /var/lib/apt/lists/*

COPY scripts/backup-metrics.sh /usr/local/bin/backup-metrics.sh
COPY scripts/backup-cron-entrypoint.sh /usr/local/bin/backup-cron-entrypoint.sh
RUN chmod +x /usr/local/bin/backup-cron-entrypoint.sh /usr/local/bin/backup-metrics.sh

ENTRYPOINT ["/usr/local/bin/backup-cron-entrypoint.sh"]
