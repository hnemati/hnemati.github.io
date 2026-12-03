/*
 * Minimal BibTeX parser for biblio.bib.
 * Produces: [{ type, key, fields: {lowername: cleanedValue}, rawFields: {lowername: rawValue} }]
 * Handles @string abbreviations, brace/quote values, `#` concatenation,
 * `%` line comments, and common LaTeX accents/markup in values.
 */
(function (global) {
  "use strict";

  var MONTHS = {
    jan: "January", feb: "February", mar: "March", apr: "April",
    may: "May", jun: "June", jul: "July", aug: "August",
    sep: "September", oct: "October", nov: "November", dec: "December"
  };

  /* LaTeX -> Unicode cleanup for display */
  var COMBINING = {
    "'": "́", "`": "̀", '"': "̈", "^": "̂",
    "~": "̃", "=": "̄", ".": "̇", "u": "̆",
    "v": "̌", "H": "̋", "c": "̧", "k": "̨",
    "r": "̊", "b": "̱", "d": "̣"
  };

  function cleanLatex(s) {
    if (!s) return "";
    var out = s;
    // symbol accents: \'e  \'{e}  {\'e}
    out = out.replace(/\\(['"`^~=.])\{?([a-zA-Z])\}?/g, function (_, cmd, ch) {
      return (ch + COMBINING[cmd]).normalize("NFC");
    });
    // letter accents need a brace or space: \v{r}  {\c c}
    out = out.replace(/\\([uvHckrbd])\s*\{([a-zA-Z])\}/g, function (_, cmd, ch) {
      return (ch + COMBINING[cmd]).normalize("NFC");
    });
    out = out.replace(/\{\\([uvHckrbd])\s+([a-zA-Z])\}/g, function (_, cmd, ch) {
      return (ch + COMBINING[cmd]).normalize("NFC");
    });
    out = out
      .replace(/\\l\b/g, "ł").replace(/\\L\b/g, "Ł")
      .replace(/\\o\b/g, "ø").replace(/\\O\b/g, "Ø")
      .replace(/\\aa\b/g, "å").replace(/\\AA\b/g, "Å")
      .replace(/\\ae\b/g, "æ").replace(/\\AE\b/g, "Æ")
      .replace(/\\ss\b/g, "ß")
      .replace(/\\&/g, "&").replace(/\\%/g, "%").replace(/\\_/g, "_")
      .replace(/\\(emph|textit|textbf|textsc|texttt|mbox)\b/g, "")
      .replace(/~/g, " ")
      .replace(/---/g, "—").replace(/--/g, "–");
    // drop remaining grouping braces and stray backslashes before spaces
    out = out.replace(/[{}]/g, "").replace(/\\ /g, " ");
    return out.replace(/\s+/g, " ").trim();
  }

  function parse(input) {
    var pos = 0, len = input.length;
    var strings = Object.assign({}, MONTHS);
    var entries = [];

    function skipWs() {
      for (;;) {
        while (pos < len && /\s/.test(input[pos])) pos++;
        if (pos < len && input[pos] === "%") {
          while (pos < len && input[pos] !== "\n") pos++;
        } else break;
      }
    }

    function expect(ch) {
      skipWs();
      if (input[pos] !== ch) {
        throw new Error("Expected '" + ch + "' at offset " + pos + ": ..." +
          input.slice(Math.max(0, pos - 20), pos + 20).replace(/\n/g, " ") + "...");
      }
      pos++;
    }

    function readName() {
      skipWs();
      var start = pos;
      while (pos < len && /[a-zA-Z0-9_:./+-]/.test(input[pos])) pos++;
      return input.slice(start, pos);
    }

    function readBraced() {
      // assumes current char is '{'
      var depth = 0, start = ++pos;
      while (pos < len) {
        var c = input[pos];
        if (c === "\\") { pos += 2; continue; }
        if (c === "{") depth++;
        else if (c === "}") {
          if (depth === 0) { return input.slice(start, pos++); }
          depth--;
        }
        pos++;
      }
      throw new Error("Unterminated braced value");
    }

    function readQuoted() {
      var start = ++pos;
      while (pos < len) {
        var c = input[pos];
        if (c === "\\") { pos += 2; continue; }
        if (c === '"') return input.slice(start, pos++);
        pos++;
      }
      throw new Error("Unterminated quoted value");
    }

    function readSingleValue() {
      skipWs();
      var c = input[pos];
      if (c === "{") return readBraced();
      if (c === '"') return readQuoted();
      var word = readName();
      if (!word) throw new Error("Value expected at offset " + pos);
      if (/^[0-9]+$/.test(word)) return word;
      return strings[word.toLowerCase()] !== undefined ? strings[word.toLowerCase()] : word;
    }

    function readValue() {
      var parts = [readSingleValue()];
      skipWs();
      while (input[pos] === "#") {
        pos++;
        parts.push(readSingleValue());
        skipWs();
      }
      return parts.join("");
    }

    while (pos < len) {
      skipWs();
      if (pos >= len) break;
      if (input[pos] !== "@") { pos++; continue; }
      var entryStart = pos;   // remembered so entries can be edited or removed in place
      pos++; // consume '@'
      var type = readName().toLowerCase();
      expect("{");

      if (type === "comment" || type === "preamble") {
        // skip to matching close brace
        pos--; readBraced();
        continue;
      }
      if (type === "string") {
        var sname = readName();
        expect("=");
        strings[sname.toLowerCase()] = readValue();
        skipWs();
        expect("}");
        continue;
      }

      var key = readName();
      var entry = { type: type, key: key, fields: {}, rawFields: {} };
      skipWs();
      while (input[pos] === ",") {
        pos++;
        skipWs();
        if (input[pos] === "}") break;
        var fname = readName().toLowerCase();
        expect("=");
        var raw = readValue();
        entry.rawFields[fname] = raw;
        entry.fields[fname] = cleanLatex(raw);
        skipWs();
      }
      expect("}");
      entry.raw = input.slice(entryStart, pos);
      entry.range = [entryStart, pos];
      entries.push(entry);
    }
    return entries;
  }

  global.BibTeX = { parse: parse, cleanLatex: cleanLatex };
})(window);
