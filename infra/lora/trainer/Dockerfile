# AIVO per-student LoRA trainer. Requires the NVIDIA Container Toolkit on the host (`--gpus all`).
FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04@sha256:2fcc4280646484290cc50dce5e65f388dd04352b07cbe89a635703bd1f9aedb6

ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-pip git && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
# Install a CUDA-matched torch first, then the rest.
RUN pip3 install --upgrade pip && \
    pip3 install torch --index-url https://download.pytorch.org/whl/cu124 && \
    pip3 install -r requirements.txt

COPY app.py train.py ./

ENV ADAPTER_DIR=/adapters PORT=8081
EXPOSE 8081
VOLUME ["/adapters"]
CMD ["python3", "app.py"]
