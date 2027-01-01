/* Mindset OS — Rich Markdown + Table Renderer for AI Mini & AI Studio (no external deps, XSS-safe)
 * Renders headings, bold/italic/code, lists, fenced code blocks, blockquotes, horizontal rules,
 * AND full GitHub-style Markdown tables with horizontal scroll wrapper and clean WYSIWYG styling.
 * Also exposes window.MINDSET_RICH_MD.render(text) and .plainTable(text) helpers.
 */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderInline(raw) {
    var s = esc(raw);
    // Protect inline code spans first
    var codeTokens = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, code) {
      var idx = codeTokens.length;
      codeTokens.push("<code>" + code + "</code>");
      return "\u0000CODE" + idx + "\u0000";
    });
    // Links [text](https://...)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // Bold + Italic
    s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    // Italic (avoid matching inside words/snake_case)
    s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:;])/g, "$1<em>$2</em>");
    s = s.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:;])/g, "$1<em>$2</em>");
    // Strikethrough
    s = s.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    // Restore inline code
    s = s.replace(/\u0000CODE(\d+)\u0000/g, function (_, n) { return codeTokens[Number(n)] || ""; });
    return s;
  }

  function isTableSeparator(line) {
    var t = String(line || "").trim();
    if (!t || t.indexOf("-") === -1) return false;
    // Must consist only of |, -, :, spaces, and have at least one dash
    if (!/^[\|\s:\-]+$/.test(t)) return false;
    if (!/\-+/.test(t)) return false;
    return true;
  }

  function splitTableRow(line) {
    var t = String(line || "").trim();
    if (t.charAt(0) === "|") t = t.slice(1);
    if (t.charAt(t.length - 1) === "|") t = t.slice(0, -1);
    // Handle escaped pipes \|
    var cells = [];
    // Pipe placeholder token so \| is NOT treated as a split character below
    t = t.replace(/\\\|/g, "\u0000PIPE\u0000");
    var parts = t.split("|");
    for (var p = 0; p < parts.length; p++) {
      cells.push(parts[p].replace(/\u0000PIPE\u0000/g, "|").trim());
    }
    return cells;
  }

  function alignmentOf(sepCell) {
    var c = String(sepCell || "").trim();
    var left = c.charAt(0) === ":";
    var right = c.charAt(c.length - 1) === ":";
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return "";
  }

  function renderTableHtml(headerCells, aligns, bodyRows) {
    var thead = "<thead><tr>";
    for (var h = 0; h < headerCells.length; h++) {
      var al = aligns[h] ? ' style="text-align:' + aligns[h] + '"' : "";
      thead += "<th" + al + ">" + renderInline(headerCells[h] || "") + "</th>";
    }
    thead += "</tr></thead>";

    var tbody = "<tbody>";
    for (var r = 0; r < bodyRows.length; r++) {
      var row = bodyRows[r];
      tbody += "<tr>";
      for (var c = 0; c < headerCells.length; c++) {
        var cell = row[c] !== undefined ? row[c] : "";
        var cal = aligns[c] ? ' style="text-align:' + aligns[c] + '"' : "";
        tbody += "<td" + cal + ">" + renderInline(cell) + "</td>";
      }
      tbody += "</tr>";
    }
    tbody += "</tbody>";
    return (
      '<div class="aim-table-wrap" role="region" aria-label="Bảng dữ liệu" tabindex="0">' +
      '<table class="aim-table">' + thead + tbody + "</table>" +
      "</div>"
    );
  }

  function renderMarkdown(md) {
    var src = String(md == null ? "" : md).replace(/\r\n?/g, "\n");
    if (!src.trim()) return "";

    var lines = src.split("\n");
    var out = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];
      var trimmed = line.trim();

      // Fenced code block
      if (/^```/.test(trimmed)) {
        var lang = trimmed.slice(3).trim();
        var codeLines = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i].trim())) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        out.push(
          '<pre class="aim-code-block"><code' + (lang ? ' data-lang="' + esc(lang) + '"' : "") + ">" +
          esc(codeLines.join("\n")) + "</code></pre>"
        );
        continue;
      }

      // Blank line
      if (!trimmed) {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^(\-\s*){3,}$|^(\*\s*){3,}$|^(_\s*){3,}$/.test(trimmed)) {
        out.push('<hr class="aim-hr" />');
        i++;
        continue;
      }

      // Heading
      var hm = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (hm) {
        var rawLevel = hm[1].length;
        var level = Math.min(rawLevel, 4);
        var tag = "h" + (level + 2); // h1->h3, h2->h4, h3->h5, h4->h6 inside chat bubbles
        out.push("<" + tag + ' class="aim-h aim-h' + level + '">' + renderInline(hm[2]) + "</" + tag + ">");
        i++;
        continue;
      }

      // Blockquote
      if (/^>\s?/.test(trimmed)) {
        var qLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        out.push('<blockquote class="aim-quote">' + qLines.map(renderInline).join("<br />") + "</blockquote>");
        continue;
      }

      // Markdown Table (header row + separator row with >=1 pipe)
      if (
        trimmed.indexOf("|") !== -1 &&
        i + 1 < lines.length &&
        lines[i + 1].trim().indexOf("|") !== -1 &&
        isTableSeparator(lines[i + 1])
      ) {
        var headerCells = splitTableRow(line);
        var sepCells = splitTableRow(lines[i + 1]);
        var colCount = headerCells.length;
        // Ensure last cell might absorb extra if separator has fewer/more; normalize widths
        if (sepCells.length !== colCount && sepCells.length >= 1) {
          // If header has trailing pipe producing exact count, use sepCells length if valid
          if (sepCells.length > colCount) colCount = sepCells.length;
        }
        var aligns = [];
        for (var a = 0; a < colCount; a++) {
          aligns.push(alignmentOf(sepCells[a] || sepCells[sepCells.length - 1] || ""));
        }
        if (headerCells.length < colCount) {
          while (headerCells.length < colCount) headerCells.push("");
        }
        i += 2;
        var bodyRows = [];
        while (i < lines.length) {
          var rtrim = lines[i].trim();
          if (!rtrim || rtrim.indexOf("|") === -1) break;
          // Stop if next block starts (heading/code/quote) or another separator without pipe? Keep table rows
          if (/^```/.test(rtrim) || /^#{1,4}\s+/.test(rtrim) || /^>\s?/.test(rtrim)) break;
          bodyRows.push(splitTableRow(lines[i]));
          i++;
        }
        out.push(renderTableHtml(headerCells, aligns, bodyRows));
        continue;
      }

      // Unordered list (group contiguous bullet items)
      if (/^[-*+]\s+/.test(trimmed)) {
        var ulItems = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          ulItems.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
          i++;
        }
        out.push('<ul class="aim-list">' + ulItems.map(function (it) { return "<li>" + renderInline(it) + "</li>"; }).join("") + "</ul>");
        continue;
      }

      // Ordered list (group contiguous numbered items)
      if (/^\d+[.)]\s+/.test(trimmed)) {
        var olItems = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          olItems.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
          i++;
        }
        out.push('<ol class="aim-list aim-list-ol">' + olItems.map(function (it) { return "<li>" + renderInline(it) + "</li>"; }).join("") + "</ol>");
        continue;
      }

      // Regular paragraph (collect contiguous plain lines)
      var pLines = [];
      while (i < lines.length) {
        var pt = lines[i].trim();
        if (!pt || /^```/.test(pt) || /^#{1,4}\s+/.test(pt) || /^>\s?/.test(pt) || /^[-*+]\s+/.test(pt) || /^\d+[.)]\s+/.test(pt)) break;
        if (pt.indexOf("|") !== -1 && i + 1 < lines.length && lines[i + 1].trim().indexOf("|") !== -1 && isTableSeparator(lines[i + 1])) break;
        pLines.push(pt);
        i++;
      }
      out.push('<p class="aim-p">' + pLines.map(renderInline).join("<br />") + "</p>");
    }

    return out.join("");
  }

  window.MINDSET_RICH_MD = {
    render: renderMarkdown,
    esc: esc
  };
})();
