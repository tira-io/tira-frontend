# The frontend as a container: the static build behind nginx.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The addresses are fixed when the image is built (see src/env.ts). The defaults are the backend of the TIRA
# development stack, which the browser calls directly (the API allows every origin).
ARG TIRA_API_URL=https://127.0.0.1:8080
ARG TIRA_LEGACY_API_URL=https://127.0.0.1:8080
ENV TIRA_DATA_SOURCE=v1 TIRA_API_URL=$TIRA_API_URL TIRA_LEGACY_API_URL=$TIRA_LEGACY_API_URL
RUN npm run build

FROM nginx:1-alpine
COPY docker/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
