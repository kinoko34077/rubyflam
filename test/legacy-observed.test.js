import test from "node:test";
import assert from "node:assert/strict";
import {parseRenderableRubySegments as R,normalizeNarouRubyText as normalize,parseLegacyRuby as L,parseNarou as N,parseAozora as A,restoreOriginal} from "rubyflam";
// Captured from a direct comparison with JO blob 24518621cb7816f8daee6bc67911a14bed74cac6.
// Retain only the changed boundary cases, not the entire old parser.
const cases=[
  {
    "input": "漢字《がんじ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《がんじ》",
        "base": "漢字",
        "ruby": "がんじ"
      }
    ]
  },
  {
    "input": "𠮷野《よしの》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "𠮷野《よしの》",
        "base": "𠮷野",
        "ruby": "よしの"
      }
    ]
  },
  {
    "input": "😀漢字《かんじ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "😀"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜😀漢字《よみ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "😀漢字《よみ》",
        "base": "😀漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "｜かな漢字《かんじ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "かな漢字《かんじ》",
        "base": "かな漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜前\n漢字《かんじ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "前\n漢字《かんじ》",
        "base": "前\n漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "漢字《かん\nじ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "漢字《かん\nじ》"
      }
    ]
  },
  {
    "input": "｜漢字《かん\nじ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かん\nじ》",
        "base": "漢字",
        "ruby": "かん\nじ"
      }
    ]
  },
  {
    "input": "漢字《未完\n学校《がっこう》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "漢字《未完\n学校《がっこう》"
      }
    ]
  },
  {
    "input": "|長い漢字《よみ》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "長い漢字《よみ》",
        "base": "長い漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "漢字《かんじ》\r\n学校《がっこう》",
    "markers": null,
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      },
      {
        "type": "text",
        "text": "\r\n"
      },
      {
        "type": "ruby",
        "text": "学校《がっこう》",
        "base": "学校",
        "ruby": "がっこう"
      }
    ]
  },
  {
    "input": "漢字《がんじ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《がんじ》",
        "base": "漢字",
        "ruby": "がんじ"
      }
    ]
  },
  {
    "input": "𠮷野《よしの》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "ruby",
        "text": "𠮷野《よしの》",
        "base": "𠮷野",
        "ruby": "よしの"
      }
    ]
  },
  {
    "input": "😀漢字《かんじ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "text",
        "text": "😀"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜😀漢字《よみ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "ruby",
        "text": "😀漢字《よみ》",
        "base": "😀漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "｜かな漢字《かんじ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "text",
        "text": "｜かな"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜前\n漢字《かんじ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "text",
        "text": "｜前\n"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "漢字《かん\nじ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "text",
        "text": "漢字《かん\nじ》"
      }
    ]
  },
  {
    "input": "｜漢字《かん\nじ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かん\nじ》",
        "base": "漢字",
        "ruby": "かん\nじ"
      }
    ]
  },
  {
    "input": "漢字《未完\n学校《がっこう》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "text",
        "text": "漢字《未完\n学校《がっこう》"
      }
    ]
  },
  {
    "input": "|長い漢字《よみ》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "text",
        "text": "|長い"
      },
      {
        "type": "ruby",
        "text": "漢字《よみ》",
        "base": "漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "漢字《かんじ》\r\n学校《がっこう》",
    "markers": null,
    "options": {
      "maxBaseLength": 3,
      "maxRubyLength": 4
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      },
      {
        "type": "text",
        "text": "\r\n"
      },
      {
        "type": "ruby",
        "text": "学校《がっこう》",
        "base": "学校",
        "ruby": "がっこう"
      }
    ]
  },
  {
    "input": "漢字《がんじ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《がんじ》",
        "base": "漢字",
        "ruby": "がんじ"
      }
    ]
  },
  {
    "input": "𠮷野《よしの》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "𠮷野《よしの》",
        "base": "𠮷野",
        "ruby": "よしの"
      }
    ]
  },
  {
    "input": "😀漢字《かんじ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "text",
        "text": "😀"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜😀漢字《よみ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "😀漢字《よみ》",
        "base": "😀漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "｜かな漢字《かんじ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "かな漢字《かんじ》",
        "base": "かな漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜前\n漢字《かんじ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "前\n漢字《かんじ》",
        "base": "前\n漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "漢字《かん\nじ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "text",
        "text": "漢字《かん\nじ》"
      }
    ]
  },
  {
    "input": "｜漢字《かん\nじ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かん\nじ》",
        "base": "漢字",
        "ruby": "かん\nじ"
      }
    ]
  },
  {
    "input": "漢字《未完\n学校《がっこう》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "text",
        "text": "漢字《未完\n学校《がっこう》"
      }
    ]
  },
  {
    "input": "|長い漢字《よみ》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "長い漢字《よみ》",
        "base": "長い漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "漢字《かんじ》\r\n学校《がっこう》",
    "markers": null,
    "options": {
      "allowLooseNarouImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      },
      {
        "type": "text",
        "text": "\r\n"
      },
      {
        "type": "ruby",
        "text": "学校《がっこう》",
        "base": "学校",
        "ruby": "がっこう"
      }
    ]
  },
  {
    "input": "漢字《がんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《がんじ》",
        "base": "漢字",
        "ruby": "がんじ"
      }
    ]
  },
  {
    "input": "𠮷野《よしの》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "𠮷野《よしの》",
        "base": "𠮷野",
        "ruby": "よしの"
      }
    ]
  },
  {
    "input": "😀漢字《かんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "😀"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜😀漢字《よみ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "😀漢字《よみ》",
        "base": "😀漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "｜かな漢字《かんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "かな漢字《かんじ》",
        "base": "かな漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜前\n漢字《かんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "前\n漢字《かんじ》",
        "base": "前\n漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "漢字《かん\nじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "漢字《かん\nじ》"
      }
    ]
  },
  {
    "input": "｜漢字《かん\nじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かん\nじ》",
        "base": "漢字",
        "ruby": "かん\nじ"
      }
    ]
  },
  {
    "input": "漢字《未完\n学校《がっこう》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "漢字《未完\n学校《がっこう》"
      }
    ]
  },
  {
    "input": "|長い漢字《よみ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "長い漢字《よみ》",
        "base": "長い漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "漢字《かんじ》\r\n学校《がっこう》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      },
      {
        "type": "text",
        "text": "\r\n"
      },
      {
        "type": "ruby",
        "text": "学校《がっこう》",
        "base": "学校",
        "ruby": "がっこう"
      }
    ]
  },
  {
    "input": "漢字《がんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《がんじ》",
        "base": "漢字",
        "ruby": "がんじ"
      }
    ]
  },
  {
    "input": "𠮷野《よしの》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "𠮷野《よしの》",
        "base": "𠮷野",
        "ruby": "よしの"
      }
    ]
  },
  {
    "input": "😀漢字《かんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "text",
        "text": "😀"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜😀漢字《よみ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "😀漢字《よみ》",
        "base": "😀漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "｜かな漢字《かんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "かな漢字《かんじ》",
        "base": "かな漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜前\n漢字《かんじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "前\n漢字《かんじ》",
        "base": "前\n漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "漢字《かん\nじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "text",
        "text": "漢字《かん\nじ》"
      }
    ]
  },
  {
    "input": "｜漢字《かん\nじ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かん\nじ》",
        "base": "漢字",
        "ruby": "かん\nじ"
      }
    ]
  },
  {
    "input": "漢字《未完\n学校《がっこう》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "text",
        "text": "漢字《未完\n学校《がっこう》"
      }
    ]
  },
  {
    "input": "|長い漢字《よみ》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "長い漢字《よみ》",
        "base": "長い漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "漢字《かんじ》\r\n学校《がっこう》",
    "markers": {
      "open": "(",
      "close": ")"
    },
    "options": {
      "allowLooseNarouImplicitBase": true,
      "allowLoosePageImplicitBase": true
    },
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      },
      {
        "type": "text",
        "text": "\r\n"
      },
      {
        "type": "ruby",
        "text": "学校《がっこう》",
        "base": "学校",
        "ruby": "がっこう"
      }
    ]
  },
  {
    "input": "漢字《がんじ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《がんじ》",
        "base": "漢字",
        "ruby": "がんじ"
      }
    ]
  },
  {
    "input": "𠮷野《よしの》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "𠮷野《よしの》",
        "base": "𠮷野",
        "ruby": "よしの"
      }
    ]
  },
  {
    "input": "😀漢字《かんじ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "😀"
      },
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜😀漢字《よみ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "😀漢字《よみ》",
        "base": "😀漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "｜かな漢字《かんじ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "かな漢字《かんじ》",
        "base": "かな漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "｜前\n漢字《かんじ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "前\n漢字《かんじ》",
        "base": "前\n漢字",
        "ruby": "かんじ"
      }
    ]
  },
  {
    "input": "漢字《かん\nじ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "漢字《かん\nじ》"
      }
    ]
  },
  {
    "input": "｜漢字《かん\nじ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かん\nじ》",
        "base": "漢字",
        "ruby": "かん\nじ"
      }
    ]
  },
  {
    "input": "漢字《未完\n学校《がっこう》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "text",
        "text": "漢字《未完\n学校《がっこう》"
      }
    ]
  },
  {
    "input": "|長い漢字《よみ》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "長い漢字《よみ》",
        "base": "長い漢字",
        "ruby": "よみ"
      }
    ]
  },
  {
    "input": "漢字《かんじ》\r\n学校《がっこう》",
    "markers": {
      "open": "[[",
      "close": "]]"
    },
    "options": {},
    "expected": [
      {
        "type": "ruby",
        "text": "漢字《かんじ》",
        "base": "漢字",
        "ruby": "かんじ"
      },
      {
        "type": "text",
        "text": "\r\n"
      },
      {
        "type": "ruby",
        "text": "学校《がっこう》",
        "base": "学校",
        "ruby": "がっこう"
      }
    ]
  }
];
test("legacy observed boundary parity except corrected Unicode corruption",()=>{
 for(const {input,markers,options,expected} of cases){
  assert.deepEqual(R(input,markers??undefined,options),expected,input);
  assert.equal(restoreOriginal(L(input,markers??undefined,options)),input);
 }
});
test("legacy normalizer does not double-insert a bar",()=>{
 const options={maxBaseLength:3,maxRubyLength:4};
 for(const source of ["｜かな漢字《かんじ》","|長い漢字《よみ》","漢字｜(かんじ)学校《がっこう》"]){assert.equal(normalize(source,options),source);}
});
test("legacy newline rule does not leak into official modes",()=>{
 const source="｜前\n漢字《かんじ》";
 assert.equal(L(source).segments.find(s=>s.type==="ruby").base,"前\n漢字");
 for(const p of [N,A])assert.equal(p(source).segments.find(s=>s.type==="ruby").base,"漢字");
});
