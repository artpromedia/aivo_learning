require 'json'

# AIVO Focus — iOS Family Controls native module (local Expo module).
# Compiles ONLY the app-side sources at this directory level; the extension
# targets under targets/ are created and compiled by the config plugin
# (plugins/withAivoFocus.js), never by this pod.
Pod::Spec.new do |s|
  s.name           = 'AivoFocus'
  s.version        = '1.0.0'
  s.summary        = 'AIVO Focus iOS Family Controls module (Screen Time shielding)'
  s.description    = 'FamilyControls authorization, FamilyActivityPicker selection (on-device only), ManagedSettings shields, DeviceActivity scheduling, Guided Access observation and honest supervised Single App Mode for AIVO Focus.'
  s.author         = 'AIVO Learning'
  s.homepage       = 'https://aivolearning.com'
  s.license        = { :type => 'UNLICENSED' }
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.4'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Top level only — targets/** belongs to the extension targets.
  s.source_files = '*.swift'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }
end
