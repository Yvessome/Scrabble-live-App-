# Scrabble Live — image minimale, aucune dépendance à installer
FROM node:20-alpine

WORKDIR /app
# L'application n'a aucune dépendance npm : on copie simplement le code.
COPY server.js package.json ./
COPY public ./public
COPY tools ./tools
COPY docs ./docs
COPY README.md ./

# Les données (partie en cours + archives) vivent dans /data :
# montez-y un volume pour qu'elles survivent aux redémarrages.
ENV DATA_DIR=/data
ENV PORT=8080
RUN mkdir -p /data && addgroup -S app && adduser -S app -G app && chown -R app:app /app /data
USER app

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health > /dev/null || exit 1

CMD ["node", "server.js"]
