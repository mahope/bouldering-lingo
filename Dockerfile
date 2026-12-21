FROM nginx:alpine
# Only the public site is copied (see .dockerignore). The HTML is generated and committed, so no build step here.
COPY . /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
RUN rm -f /usr/share/nginx/html/nginx.conf /usr/share/nginx/html/Dockerfile \
    && nginx -t
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
