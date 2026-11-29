FROM node:22-alpine AS builder

WORKDIR /app

COPY admin-web/package*.json ./
RUN npm ci && npm cache clean --force

COPY admin-web/ .
# source-profile-taxonomy.ts 从 admin-web 向上四级引用 repo 根 data/
COPY data/source-profile-taxonomy.json /data/source-profile-taxonomy.json

ARG VITE_API_BASE=/api
ARG VITE_USER_WEB_ORIGIN=https://clueark.com
ENV VITE_API_BASE=${VITE_API_BASE}
ENV VITE_USER_WEB_ORIGIN=${VITE_USER_WEB_ORIGIN}

RUN npm run build

FROM nginx:1.27-alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY admin-web/docker/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
