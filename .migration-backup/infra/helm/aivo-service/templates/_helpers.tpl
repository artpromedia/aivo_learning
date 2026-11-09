{{/*
Expand the name of the chart.
*/}}
{{- define "aivo-service.name" -}}
{{- default .Values.serviceName .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "aivo-service.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Values.serviceName .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "aivo-service.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "aivo-service.labels" -}}
helm.sh/chart: {{ include "aivo-service.chart" . }}
{{ include "aivo-service.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: aivo-platform
{{- end }}

{{/*
Selector labels
*/}}
{{- define "aivo-service.selectorLabels" -}}
app.kubernetes.io/name: {{ include "aivo-service.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Create the name of the service account to use
*/}}
{{- define "aivo-service.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "aivo-service.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{/*
Create the image reference. Prefers an immutable digest; falls back to a tag.
image.repository is the FULL image repository (e.g. ghcr.io/artpromedia/aivo-identity-svc) —
CI sets it per-release from ci/components.json (imagePrefix + image). It is required, and a
digest (preferred) or tag must also be set, so a release can never deploy an unpinned image.
*/}}
{{- define "aivo-service.image" -}}
{{- $repo := required "image.repository must be set to the full image repository (e.g. ghcr.io/artpromedia/aivo-identity-svc)" .Values.image.repository -}}
{{- if .Values.image.digest -}}
{{- printf "%s@%s" $repo .Values.image.digest -}}
{{- else -}}
{{- printf "%s:%s" $repo (required "image.digest or image.tag must be set (no floating default)" .Values.image.tag) -}}
{{- end -}}
{{- end }}
