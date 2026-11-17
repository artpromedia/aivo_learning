Pod::Spec.new do |s|
  s.name = 'StagePointer'
  s.version = '1.0.0'
  s.summary = 'Typed, cancellation-aware learner stage pointer view'
  s.description = s.summary
  s.license = { :type => 'MIT' }
  s.author = 'Aivo'
  s.homepage = 'https://aivolearning.com'
  s.platform = :ios, '15.1'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
