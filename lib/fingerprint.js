'use strict';

/**
 * Returns true if `ip` matches either player's stored fingerprint.
 * Used to block same-device, different-account spectating.
 *
 * @param {string|null|undefined} ip
 * @param {{ white?: string, black?: string }|null|undefined} playerFingerprints
 * @returns {boolean}
 */
function matchesAnyPlayerFingerprint(ip, playerFingerprints) {
    if (!ip || !playerFingerprints) return false;
    return ip === playerFingerprints.white || ip === playerFingerprints.black;
}

module.exports = { matchesAnyPlayerFingerprint };
