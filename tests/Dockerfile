# The tests that need a browser or a running server, as an image: Playwright's own, the first stage of the site's Dockerfile
# and tests/. Nothing is mounted and no port is used, so it runs wherever Docker does. Used by scripts/proev-image.sh.
ARG BYG
FROM ${BYG} AS byg
# The browsers in the image are the ones the Playwright in package-lock.json asks for. Upgrade the two together.
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
WORKDIR /proever
COPY --from=byg /byg ./
COPY scripts scripts
COPY tests tests
COPY Dockerfile ./
# Unpack the old site and build the new one from its data here, so the tests that run side by side share them.
RUN node -e "import('./scripts/lib/facit.mjs').then((f) => f.newSite())"
