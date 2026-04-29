FROM gitpod/workspace-full:latest

USER root
# Instalar Java 17 y herramientas necesarias
RUN apt-get update && apt-get install -y openjdk-17-jdk unzip wget && rm -rf /var/lib/apt/lists/*

# Descargar Android SDK command-line tools
RUN mkdir -p /usr/local/android-sdk/cmdline-tools && \
    wget -q https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -O /tmp/cmdtools.zip && \
    unzip -q /tmp/cmdtools.zip -d /usr/local/android-sdk/cmdline-tools && \
    mv /usr/local/android-sdk/cmdline-tools/cmdline-tools/* /usr/local/android-sdk/cmdline-tools/ && \
    rm -rf /usr/local/android-sdk/cmdline-tools/cmdline-tools && \
    rm /tmp/cmdtools.zip

# Configurar variables de entorno
ENV ANDROID_SDK_ROOT=/usr/local/android-sdk
ENV PATH=$PATH:$ANDROID_SDK_ROOT/cmdline-tools/bin:$ANDROID_SDK_ROOT/platform-tools

# Aceptar licencias e instalar SDK mínimo (api 36)
RUN yes | sdkmanager --licenses && \
    sdkmanager "platforms;android-36" "build-tools;36.0.0"

USER gitpod
