FROM harbor.k8s.internal.egon.top/stage11-platform/nginx-unprivileged@sha256:1e31c2253d7f0ff6f02ebc801a2c9d9b7dc5ecb8046816d59e25dc822e9cf0f7
WORKDIR /srv/app
COPY --chown=101:101 dist/ /srv/app/
COPY --chown=101:101 nginx/default.conf /etc/nginx/conf.d/default.conf
USER 101:101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
