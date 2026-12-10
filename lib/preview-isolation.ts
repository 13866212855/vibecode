// 试玩预览的隔离处理（作品广场与后台「试玩」共用）。
//
// 作品代码来自其他同学。预览 iframe 不再带 allow-same-origin，作品脚本运行在隔离源里，
// 读不到登录会话、主页面和浏览器本地存储。其中本地存储被很多作品用来存最高分，而隔离源下
// 访问 localStorage / sessionStorage 会直接抛 SecurityError，所以在作品代码之前注入一份
// 内存实现兜底。只影响预览这一份副本，不改动保存的作品文件。
//
// 注意：工作台沙箱（载入作品到工作台）依赖父页面访问子框架来截图和唤醒，这里不处理。

// 纯 ES5、纯 ASCII：机房学生机的浏览器内核可能很旧
const STORAGE_SHIM_SCRIPT = `(function () {
  function MemoryStorage() {
    var data = {};
    this.getItem = function (key) {
      key = String(key);
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    };
    this.setItem = function (key, value) {
      data[String(key)] = String(value);
    };
    this.removeItem = function (key) {
      delete data[String(key)];
    };
    this.clear = function () {
      data = {};
    };
    this.key = function (index) {
      var keys = Object.keys(data);
      return index < keys.length ? keys[index] : null;
    };
    try {
      Object.defineProperty(this, 'length', {
        configurable: true,
        get: function () {
          return Object.keys(data).length;
        }
      });
    } catch (e) {}
  }
  function patch(name) {
    try {
      var nativeStorage = window[name];
      if (nativeStorage) return;
    } catch (e) {}
    try {
      var store = new MemoryStorage();
      Object.defineProperty(window, name, {
        configurable: true,
        get: function () {
          return store;
        }
      });
    } catch (e) {}
  }
  patch('localStorage');
  patch('sessionStorage');
})();`;

// 只匹配真正的 <html> / <head> 起始标签（<header ...> 不算）
const HTML_OPEN_TAG = /<html(?:\s[^>]*)?>/i;
const HEAD_OPEN_TAG = /<head(?:\s[^>]*)?>/i;

function injectAfterTag(html: string, tagPattern: RegExp, snippet: string): string | null {
  const match = tagPattern.exec(html);
  if (!match || match.index === undefined) return null;
  const at = match.index + match[0].length;
  return html.slice(0, at) + snippet + html.slice(at);
}

/** 给作品 HTML 的最前面补上本地存储兜底脚本，供不带 allow-same-origin 的预览 iframe 使用。 */
export function buildIsolatedPreviewHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  const shim = `<script>${STORAGE_SHIM_SCRIPT}</script>`;
  return (
    injectAfterTag(rawHtml, HTML_OPEN_TAG, shim) ??
    injectAfterTag(rawHtml, HEAD_OPEN_TAG, shim) ??
    shim + rawHtml
  );
}
