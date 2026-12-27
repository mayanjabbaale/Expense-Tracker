FROM node:lts-alpine AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web .
RUN npm run build

FROM golang:alpine AS api
WORKDIR /api
COPY api/go.mod api/go.sum ./
RUN go mod download
COPY api .
RUN CGO_ENABLED=0 go build -o /server .

FROM alpine
COPY --from=api /server /server
COPY --from=web /web/out /public
ENV STATIC_DIR=/public
CMD ["/server"]