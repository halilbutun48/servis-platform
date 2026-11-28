FROM node:20-alpine
RUN apk add --no-cache openssl
ARG SOURCE_REVISION=unknown
ARG SOURCE_TREE_SHA256=unknown
ARG SOURCE_MANIFEST_SHA256=unknown
ARG BUILD_TIMESTAMP=unknown
LABEL org.opencontainers.image.title="SeferPakt API" \
      org.opencontainers.image.revision="$SOURCE_REVISION" \
      org.opencontainers.image.source-sha256="$SOURCE_TREE_SHA256" \
      org.opencontainers.image.source-manifest-sha256="$SOURCE_MANIFEST_SHA256" \
      org.opencontainers.image.created="$BUILD_TIMESTAMP"
WORKDIR /app/backend
COPY package.json package-lock.json* ./
# Prisma Client generate için schema install aşamasında da mevcut olsun
COPY prisma ./prisma
RUN npm ci
COPY . .
# Schema değişikliklerinde cache yüzünden eski prisma client kalmasın. Prisma's
# canonical generator replaces the client directory; remove the npm-ci copy in
# this image layer so overlayfs does not report EXDEV during the replacement.
RUN rm -rf node_modules/.prisma/client
RUN npm run prisma:generate
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=25s --retries=18 \
  CMD node -e "fetch('http://127.0.0.1:3000/health',{headers:{'x-forwarded-proto':'https'}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
