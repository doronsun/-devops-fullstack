# --- build stage ---
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci || npm install
COPY . .
RUN npm run build

# --- final stage ---
FROM nginx:1.27-alpine
# קבצי האתר
COPY --from=build /app/dist /usr/share/nginx/html
# favicon כדי למנוע 404
COPY --from=build /app/public/favicon.ico /usr/share/nginx/html/favicon.ico
