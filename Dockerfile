# The frontend as a container: the static build behind nginx, which also forwards the API of the backend,
# so that the browser talks to one origin (no CORS, and the content security policy needs no API host).
# The data source `v1` and the API on the frontend's origin are fixed at build time (see src/env.ts);
# the backend is chosen when the container starts with TIRA_BACKEND_URL.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV TIRA_DATA_SOURCE=v1 TIRA_API_URL=
RUN npm run build

FROM nginx:1-alpine
ENV NGINX_ENVSUBST_FILTER=^TIRA_ \
    TIRA_BACKEND_URL=http://tira-backend
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
