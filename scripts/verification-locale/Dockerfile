# Machine Linux de la vérification locale (scripts/verifier-local.sh) : les
# outils de scripts/e2e-ci.sh, le moteur, puis le commit à vérifier. Du plus
# stable au plus changeant : sans nouvelle dépendance ni nouveau moteur, seule
# la fin est refaite.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 TZ=Europe/Zurich
RUN apt-get update && apt-get install -y sudo curl ca-certificates git git-lfs jq unzip xz-utils build-essential pkg-config file libssl-dev procps lsof util-linux tzdata \
  libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev xvfb xdotool imagemagick python3 python3-pil ffmpeg poppler-utils
RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs && npm i -g pnpm@10.28.2
RUN useradd -m -s /bin/bash essai && echo 'essai ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/essai
USER essai
WORKDIR /home/essai
ENV PATH=/home/essai/.cargo/bin:/home/essai/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin GIT_LFS_SKIP_SMUDGE=1 CI=true
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal
RUN git config --global user.email essai@exemple.invalid && git config --global user.name essai
# Typst de la même version que celui de l'app (src-tauri/Cargo.toml)
ARG TYPST
RUN mkdir -p ~/.local/bin && curl -fsSL "https://github.com/typst/typst/releases/download/v$TYPST/typst-$(uname -m)-unknown-linux-musl.tar.xz" | tar -xJ --strip-components=1 -C ~/.local/bin "typst-$(uname -m)-unknown-linux-musl/typst"
# Dépendances de l'app et Chromium de Playwright
COPY --chown=essai package.json pnpm-lock.yaml prep/
RUN cd prep && pnpm install --frozen-lockfile --ignore-scripts && pnpm exec playwright install --with-deps chromium && sudo ln -sf "$(ls -d ~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome | sort | tail -1)" /usr/bin/chromium && chromium --version
# Moteur au commit moteur/COMMIT ; le clone de MathALÉA reste : les étapes
# claviers et saisie-champs le lisent
COPY --chown=essai moteur prep/moteur
COPY --chown=essai moteur.sh prep/scripts/moteur.sh
RUN mkdir -p prep/static && bash prep/scripts/moteur.sh
# Le commit à vérifier
COPY --chown=essai depot.bundle .
RUN git clone -q depot.bundle app && rm -f depot.bundle && cd app && git checkout -q --detach HEAD && pnpm install --frozen-lockfile --prefer-offline && mkdir -p build static && cp -r ../prep/static/moteur static/moteur && bash scripts/moteur-a-jour.sh && git log -1 --oneline
