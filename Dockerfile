FROM node:26-bookworm-slim AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig*.json vite.config.ts ./
COPY src/ src/
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
ENV GIACPE_BACKEND_URL=http://giacpe-backend:8080
ENV NGINX_ENVSUBST_FILTER=^GIACPE_BACKEND_URL$
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /workspace/dist/ /usr/share/nginx/html/
EXPOSE 8080
