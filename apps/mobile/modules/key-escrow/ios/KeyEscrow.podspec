# Local Expo module `key-escrow` (W2). UNVERIFIED on iOS (no Mac): see ../README.md.
Pod::Spec.new do |s|
  s.name           = 'KeyEscrow'
  s.version        = '0.1.0'
  s.summary        = 'Slowglass key escrow (iCloud Keychain sync)'
  s.description    = 'Stores the Slowglass backup key in iCloud Keychain (synchronizable) behind the KeyEscrow port.'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'Slowglass'
  s.homepage       = 'https://example.invalid/slowglass'
  s.platforms      = { :ios => '17.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
