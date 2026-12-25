FROM mcr.microsoft.com/devcontainers/javascript-node:24

# Browsers and their system libraries for the Vitest browser tests and the Playwright e2e tests.
# The version is taken from the lockfile so that it matches `npm ci`.
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright
COPY package-lock.json /tmp/package-lock.json
RUN version=$(node -p "require('/tmp/package-lock.json').packages['node_modules/playwright'].version") \
    && npx --yes playwright@${version} install --with-deps chromium \
    && chmod -R a+rX /opt/playwright \
    && rm -rf /var/lib/apt/lists/* /tmp/package-lock.json
