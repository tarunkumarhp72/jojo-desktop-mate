export const VERSION = 'v2.0.0'
export const REPO = 'https://github.com/tarunkumarhp72/jojo-desktop-mate'
export const RELEASE = `${REPO}/releases/tag/${VERSION}`

export const WINDOWS_FILE = 'jojo-2.0.0-setup.exe'
export const WINDOWS_URL = `${REPO}/releases/download/${VERSION}/${WINDOWS_FILE}`

// The Ubuntu package has not been rebuilt since v1.1.1, so it still comes from that release.
const UBUNTU_RELEASE = 'v1.1.1'
export const UBUNTU_FILE = 'jojo-1.0.0-amd64.deb'
export const UBUNTU_URL = `${REPO}/releases/download/${UBUNTU_RELEASE}/${UBUNTU_FILE}`
