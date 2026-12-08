# Dibangun dari root repo: docker build -f frontend/Dockerfile .
# Satu image nginx menyajikan dua aplikasi: staf di "/" dan kiosk di "/kiosk/".
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package*.json frontend/
COPY kiosk/package*.json kiosk/
RUN cd frontend && npm ci && cd ../kiosk && npm ci
COPY shared shared
COPY frontend frontend
COPY kiosk kiosk
RUN cd frontend && npm run build && cd ../kiosk && npm run build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
COPY --from=build /app/kiosk/dist /usr/share/nginx/html/kiosk
EXPOSE 80
