// @ts-nocheck
function stryNS_9fa48() {
  var g = typeof globalThis === 'object' && globalThis && globalThis.Math === Math && globalThis || new Function("return this")();
  var ns = g.__stryker__ || (g.__stryker__ = {});
  if (ns.activeMutant === undefined && g.process && g.process.env && g.process.env.__STRYKER_ACTIVE_MUTANT__) {
    ns.activeMutant = g.process.env.__STRYKER_ACTIVE_MUTANT__;
  }
  function retrieveNS() {
    return ns;
  }
  stryNS_9fa48 = retrieveNS;
  return retrieveNS();
}
stryNS_9fa48();
function stryCov_9fa48() {
  var ns = stryNS_9fa48();
  var cov = ns.mutantCoverage || (ns.mutantCoverage = {
    static: {},
    perTest: {}
  });
  function cover() {
    var c = cov.static;
    if (ns.currentTestId) {
      c = cov.perTest[ns.currentTestId] = cov.perTest[ns.currentTestId] || {};
    }
    var a = arguments;
    for (var i = 0; i < a.length; i++) {
      c[a[i]] = (c[a[i]] || 0) + 1;
    }
  }
  stryCov_9fa48 = cover;
  cover.apply(null, arguments);
}
function stryMutAct_9fa48(id) {
  var ns = stryNS_9fa48();
  function isActive(id) {
    if (ns.activeMutant === id) {
      if (ns.hitCount !== void 0 && ++ns.hitCount > ns.hitLimit) {
        throw new Error('Stryker: Hit count limit reached (' + ns.hitCount + ')');
      }
      return true;
    }
    return false;
  }
  stryMutAct_9fa48 = isActive;
  return isActive(id);
}
export interface PieceCapability {
  viewRange: number;
  sightStrength: number;
  jammingValue: number;
  showThreatening: boolean;
  showThreatened: boolean;
  friction: boolean;
  value: number;
}
export type PieceCapabilities = Record<string, PieceCapability>;
export const pieceCapabilitiesDefault: PieceCapabilities = stryMutAct_9fa48("0") ? {} : (stryCov_9fa48("0"), {
  P: stryMutAct_9fa48("1") ? {} : (stryCov_9fa48("1"), {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("2") ? true : (stryCov_9fa48("2"), false),
    showThreatened: stryMutAct_9fa48("3") ? true : (stryCov_9fa48("3"), false),
    friction: stryMutAct_9fa48("4") ? false : (stryCov_9fa48("4"), true),
    value: 1
  }),
  N: stryMutAct_9fa48("5") ? {} : (stryCov_9fa48("5"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("6") ? true : (stryCov_9fa48("6"), false),
    showThreatened: stryMutAct_9fa48("7") ? true : (stryCov_9fa48("7"), false),
    friction: stryMutAct_9fa48("8") ? false : (stryCov_9fa48("8"), true),
    value: 3
  }),
  B: stryMutAct_9fa48("9") ? {} : (stryCov_9fa48("9"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("10") ? true : (stryCov_9fa48("10"), false),
    showThreatened: stryMutAct_9fa48("11") ? true : (stryCov_9fa48("11"), false),
    friction: stryMutAct_9fa48("12") ? false : (stryCov_9fa48("12"), true),
    value: 3
  }),
  R: stryMutAct_9fa48("13") ? {} : (stryCov_9fa48("13"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("14") ? true : (stryCov_9fa48("14"), false),
    showThreatened: stryMutAct_9fa48("15") ? true : (stryCov_9fa48("15"), false),
    friction: stryMutAct_9fa48("16") ? false : (stryCov_9fa48("16"), true),
    value: 5
  }),
  Q: stryMutAct_9fa48("17") ? {} : (stryCov_9fa48("17"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("18") ? true : (stryCov_9fa48("18"), false),
    showThreatened: stryMutAct_9fa48("19") ? true : (stryCov_9fa48("19"), false),
    friction: stryMutAct_9fa48("20") ? false : (stryCov_9fa48("20"), true),
    value: 9
  }),
  K: stryMutAct_9fa48("21") ? {} : (stryCov_9fa48("21"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("22") ? true : (stryCov_9fa48("22"), false),
    showThreatened: stryMutAct_9fa48("23") ? true : (stryCov_9fa48("23"), false),
    friction: stryMutAct_9fa48("24") ? false : (stryCov_9fa48("24"), true),
    value: 2
  }),
  p: stryMutAct_9fa48("25") ? {} : (stryCov_9fa48("25"), {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("26") ? true : (stryCov_9fa48("26"), false),
    showThreatened: stryMutAct_9fa48("27") ? true : (stryCov_9fa48("27"), false),
    friction: stryMutAct_9fa48("28") ? false : (stryCov_9fa48("28"), true),
    value: 1
  }),
  n: stryMutAct_9fa48("29") ? {} : (stryCov_9fa48("29"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("30") ? true : (stryCov_9fa48("30"), false),
    showThreatened: stryMutAct_9fa48("31") ? true : (stryCov_9fa48("31"), false),
    friction: stryMutAct_9fa48("32") ? false : (stryCov_9fa48("32"), true),
    value: 3
  }),
  b: stryMutAct_9fa48("33") ? {} : (stryCov_9fa48("33"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("34") ? true : (stryCov_9fa48("34"), false),
    showThreatened: stryMutAct_9fa48("35") ? true : (stryCov_9fa48("35"), false),
    friction: stryMutAct_9fa48("36") ? false : (stryCov_9fa48("36"), true),
    value: 3
  }),
  r: stryMutAct_9fa48("37") ? {} : (stryCov_9fa48("37"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("38") ? true : (stryCov_9fa48("38"), false),
    showThreatened: stryMutAct_9fa48("39") ? true : (stryCov_9fa48("39"), false),
    friction: stryMutAct_9fa48("40") ? false : (stryCov_9fa48("40"), true),
    value: 5
  }),
  q: stryMutAct_9fa48("41") ? {} : (stryCov_9fa48("41"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("42") ? true : (stryCov_9fa48("42"), false),
    showThreatened: stryMutAct_9fa48("43") ? true : (stryCov_9fa48("43"), false),
    friction: stryMutAct_9fa48("44") ? false : (stryCov_9fa48("44"), true),
    value: 9
  }),
  k: stryMutAct_9fa48("45") ? {} : (stryCov_9fa48("45"), {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: stryMutAct_9fa48("46") ? true : (stryCov_9fa48("46"), false),
    showThreatened: stryMutAct_9fa48("47") ? true : (stryCov_9fa48("47"), false),
    friction: stryMutAct_9fa48("48") ? false : (stryCov_9fa48("48"), true),
    value: 2
  })
});
const VALID_PIECES = new Set(stryMutAct_9fa48("49") ? [] : (stryCov_9fa48("49"), [stryMutAct_9fa48("50") ? "" : (stryCov_9fa48("50"), 'k'), stryMutAct_9fa48("51") ? "" : (stryCov_9fa48("51"), 'q'), stryMutAct_9fa48("52") ? "" : (stryCov_9fa48("52"), 'r'), stryMutAct_9fa48("53") ? "" : (stryCov_9fa48("53"), 'n'), stryMutAct_9fa48("54") ? "" : (stryCov_9fa48("54"), 'b'), stryMutAct_9fa48("55") ? "" : (stryCov_9fa48("55"), 'p'), stryMutAct_9fa48("56") ? "" : (stryCov_9fa48("56"), 'K'), stryMutAct_9fa48("57") ? "" : (stryCov_9fa48("57"), 'Q'), stryMutAct_9fa48("58") ? "" : (stryCov_9fa48("58"), 'R'), stryMutAct_9fa48("59") ? "" : (stryCov_9fa48("59"), 'N'), stryMutAct_9fa48("60") ? "" : (stryCov_9fa48("60"), 'B'), stryMutAct_9fa48("61") ? "" : (stryCov_9fa48("61"), 'P')]));
export function getPieceCaps(piece: string, caps: PieceCapabilities): PieceCapability {
  if (stryMutAct_9fa48("62")) {
    {}
  } else {
    stryCov_9fa48("62");
    if (stryMutAct_9fa48("65") ? false : stryMutAct_9fa48("64") ? true : stryMutAct_9fa48("63") ? VALID_PIECES.has(piece) : (stryCov_9fa48("63", "64", "65"), !VALID_PIECES.has(piece))) {
      if (stryMutAct_9fa48("66")) {
        {}
      } else {
        stryCov_9fa48("66");
        throw new Error(stryMutAct_9fa48("67") ? "" : (stryCov_9fa48("67"), 'Value Error: invalid piece passed to getPieceCaps'));
      }
    }
    return caps[piece];
  }
}