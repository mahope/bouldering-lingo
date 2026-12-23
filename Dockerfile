# The site is built in the first stage and served by nginx in the second. Everything the build fetches is pinned: both
# images by digest, Clang by date and checksum, Blood by checksum, its package by package.lock and the npm packages by
# package-lock.json. The site itself is built without a network.
#
# Building needs a machine with an x86-64-v3 CPU (AVX2), because Blood does. Running the image does not.
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS byg
WORKDIR /byg
COPY scripts/install-clang.sh scripts/clang.sha256 scripts/
RUN scripts/install-clang.sh
COPY scripts/install-blood.sh scripts/
RUN scripts/install-blood.sh
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY generator generator
RUN cd generator && PATH="$(../scripts/install-blood.sh):$PATH" && blood pkg fetch
COPY . .
# nginx.conf must not lie among the files nginx serves, and CNAME is for hosts that read the domain from a file.
RUN --network=none scripts/byg.sh && cp -al dist /site && mv /site/nginx.conf /nginx.conf && rm /site/CNAME

FROM nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8
RUN rm -r /usr/share/nginx/html
COPY --from=byg /site /usr/share/nginx/html
COPY --from=byg /nginx.conf /etc/nginx/conf.d/default.conf
RUN nginx -t
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
