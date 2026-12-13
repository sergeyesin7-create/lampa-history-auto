(function () {
  'use strict';

  if (window.__lampa_local_clean_watched_favorites) return;
  window.__lampa_local_clean_watched_favorites = true;

  var TOAST_DURATION_MS = 60000; // 1 минута
  // Укажи нужные списки избранного/закладок (историю — 'history' — сюда не включаем)
  var TARGET_LISTS = ['book', 'wath', 'favorite'];
  var CUSTOM_TOAST_ID = 'lampa-watched-favorites-toast';

  function unwrapCard(entry) {
    if (!entry || typeof entry !== 'object') return {};
    if (entry.card && typeof entry.card === 'object') return entry.card;
    if (entry.data && typeof entry.data === 'object') return entry.data;
    return entry;
  }

  function isMovie(entry) {
    if (!entry || typeof entry !== 'object') return false;
    var card = unwrapCard(entry);

    // Явные признаки сериала
    if (
      entry.card_type === 'tv' ||
      entry.card_type === 'serial' ||
      card.number_of_seasons ||
      card.seasons ||
      card.first_air_date
    ) {
      return false;
    }

    var type = card.type || card.media_type || card.method || entry.type || entry.media_type || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    // Если поля типа нет, считаем фильмом при наличии признаков фильма (title / original_title / release_date)
    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getMovieId(entry) {
    if (!entry || typeof entry !== 'object') return null;
    var card = unwrapCard(entry);

    // Поддержка формата 'movie_603' или числового/строкового id
    if (typeof entry.card_id === 'string' && entry.card_id.indexOf('movie_') === 0) {
      return entry.card_id.replace('movie_', '');
    }
    if (typeof card.card_id === 'string' && card.card_id.indexOf('movie_') === 0) {
      return card.card_id.replace('movie_', '');
    }

    var rawId = card.id || entry.id;
    if (rawId === undefined || rawId === null) return null;
    var strId = String(rawId).replace(/^movie_/, '');
    return strId !== '' ? strId : null;
  }

  function getMovieTitle(entry) {
    var card = unwrapCard(entry);
    return (
      card.title ||
      card.original_title ||
      card.name ||
      card.original_name ||
      entry.title ||
      entry.name ||
      'Фильм #' + (getMovieId(entry) || '?')
    );
  }

  function getHistoryMovieIds(favStorage) {
    var watchedIds = {};
    var entries = [];

    if (Array.isArray(favStorage)) {
      entries = favStorage.filter(function (item) {
        return item && item.type === 'history';
      });
    } else if (favStorage && typeof favStorage === 'object' && Array.isArray(favStorage.history)) {
      entries = favStorage.history;
    }

    for (var i = 0; i < entries.length; i++) {
      var item = entries[i];
      if (isMovie(item)) {
        var id = getMovieId(item);
        if (id) watchedIds[id] = true;
      }
    }

    return watchedIds;
  }

  function showTooltip(titles, durationMs) {
    if (!titles || titles.length === 0) return;

    var header = 'Убрано из избранного (есть в истории):';
    var lines = titles.map(function (title, idx) {
      return (idx + 1) + '. ' + title;
    });
    var fullText = header + '\n' + lines.join('\n');

    try {
      if (window.Lampa && Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        Lampa.Noty.show(fullText, { time: durationMs });
      }
    } catch (e) {}

    // Свой оверлей на 60 сек, чтобы уведомление гарантированно не закрылось через 2 сек
    try {
      var oldEl = document.getElementById(CUSTOM_TOAST_ID);
      if (oldEl && oldEl.parentNode) {
        oldEl.parentNode.removeChild(oldEl);
      }
      if (window.__lampa_local_watched_toast_timer) {
        clearTimeout(window.__lampa_local_watched_toast_timer);
      }

      var box = document.createElement('div');
      box.id = CUSTOM_TOAST_ID;
      box.style.cssText = [
        'position:fixed',
        'right:24px',
        'bottom:24px',
        'z-index:999999',
        'max-width:440px',
        'max-height:70vh',
        'overflow-y:auto',
        'padding:14px 18px',
        'border-radius:12px',
        'background:rgba(18, 22, 29, 0.96)',
        'color:#ffffff',
        'border:1px solid rgba(255, 255, 255, 0.16)',
        'box-shadow:0 12px 32px rgba(0, 0, 0, 0.5)',
        'font-family:sans-serif',
        'font-size:14px',
        'line-height:1.45',
        'pointer-events:none'
      ].join(';');

      var heading = document.createElement('div');
      heading.textContent = header;
      heading.style.cssText = 'font-weight:700;margin-bottom:8px;color:#38bdf8;';
      box.appendChild(heading);

      var body = document.createElement('div');
      body.textContent = lines.join('\n');
      body.style.cssText = 'white-space:pre-line;';
      box.appendChild(body);

      document.body.appendChild(box);

      window.__lampa_local_watched_toast_timer = setTimeout(function () {
        var el = document.getElementById(CUSTOM_TOAST_ID);
        if (el && el.parentNode) {
          el.parentNode.removeChild(el);
        }
      }, durationMs);
    } catch (e) {
      console.error('[LocalCleanWatchedFavorites] Tooltip error:', e);
    }
  }

  function runLocalCheckOnFavoriteOpen() {
    if (!window.Lampa || !Lampa.Storage || typeof Lampa.Storage.get !== 'function') return;

    var favStorage = Lampa.Storage.get('favorite');
    if (!favStorage) return;

    var watchedIds = getHistoryMovieIds(favStorage);
    if (Object.keys(watchedIds).length === 0) return;

    var removedTitles = [];
    var seenRemovedIds = {};
    var changed = false;

    if (Array.isArray(favStorage)) {
      var filteredFlat = favStorage.filter(function (item) {
        if (!item || typeof item !== 'object') return true;
        if (TARGET_LISTS.indexOf(item.type) === -1) return true;
        if (!isMovie(item)) return true;

        var id = getMovieId(item);
        if (id && watchedIds[id]) {
          changed = true;
          if (!seenRemovedIds[id]) {
            seenRemovedIds[id] = true;
            removedTitles.push(getMovieTitle(item));
          }
          return false;
        }
        return true;
      });

      if (changed && typeof Lampa.Storage.set === 'function') {
        Lampa.Storage.set('favorite', filteredFlat);
      }
    } else if (typeof favStorage === 'object') {
      for (var i = 0; i < TARGET_LISTS.length; i++) {
        var listKey = TARGET_LISTS[i];
        if (!Array.isArray(favStorage[listKey])) continue;

        var beforeCount = favStorage[listKey].length;
        favStorage[listKey] = favStorage[listKey].filter(function (item) {
          if (!isMovie(item)) return true;

          var id = getMovieId(item);
          if (id && watchedIds[id]) {
            if (!seenRemovedIds[id]) {
              seenRemovedIds[id] = true;
              removedTitles.push(getMovieTitle(item));
            }
            return false;
          }
          return true;
        });

        if (favStorage[listKey].length < beforeCount) {
          changed = true;
        }
      }

      if (changed && typeof Lampa.Storage.set === 'function') {
        Lampa.Storage.set('favorite', favStorage);
      }
    }

    if (removedTitles.length > 0) {
      showTooltip(removedTitles, TOAST_DURATION_MS);
    }
  }

  function isFavoriteOpenEvent(event) {
    if (event) {
      var comp =
        event.component ||
        (event.object && event.object.component) ||
        (event.activity && event.activity.component) ||
        '';
      if (comp === 'favorite') return true;
    }

    if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
      var active = Lampa.Activity.active();
      if (active && active.component === 'favorite') return true;
    }

    return false;
  }

  function init() {
    if (!window.Lampa || !Lampa.Activity || !Lampa.Activity.listener) return;

    Lampa.Activity.listener.follow('start', function (event) {
      if (isFavoriteOpenEvent(event)) {
        setTimeout(runLocalCheckOnFavoriteOpen, 150);
      }
    });
  }

  if (window.appready) {
    init();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (event) {
      if (event.type === 'ready') init();
    });
  } else {
    setTimeout(init, 1000);
  }
})();
