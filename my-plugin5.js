(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var API_BASE = 'https://cub.red/api/';

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;
    if (card.number_of_seasons || card.seasons || card.first_air_date) return false;

    var type = card.type || card.media_type || card.method || card.card_type || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getId(item) {
    if (!item || typeof item !== 'object') return null;
    var raw = item.id !== undefined && item.id !== null ? item.id : item.card_id;
    if (raw === undefined || raw === null) return null;
    return String(raw).replace(/^(movie_|tv_)/, '');
  }

  function storageGet(key) {
    try {
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
        var val = Lampa.Storage.get(key);
        if (typeof val === 'string') {
          try {
            return JSON.parse(val);
          } catch (e) {
            return val;
          }
        }
        return val;
      }
    } catch (e) {}

    try {
      var lsVal = window.localStorage ? window.localStorage.getItem(key) : null;
      if (!lsVal) return null;
      try {
        return JSON.parse(lsVal);
      } catch (e) {
        return lsVal;
      }
    } catch (e) {}

    return null;
  }

  function findToken() {
    var keys = [
      'account_token',
      'cub_token',
      'lampa_token',
      'token',
      'access_token'
    ];

    for (var i = 0; i < keys.length; i++) {
      var val = storageGet(keys[i]);
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
      if (val && typeof val === 'object') {
        if (typeof val.token === 'string' && val.token.trim()) return val.token.trim();
        if (typeof val.access_token === 'string' && val.access_token.trim()) return val.access_token.trim();
      }
    }

    var account = storageGet('account');
    if (account && typeof account === 'object') {
      if (typeof account.token === 'string' && account.token.trim()) return account.token.trim();
      if (account.user && typeof account.user.token === 'string' && account.user.token.trim()) {
        return account.user.token.trim();
      }
    }

    try {
      for (var k = 0; k < window.localStorage.length; k++) {
        var name = window.localStorage.key(k);
        if (!name) continue;
        if (/token/i.test(name)) {
          var raw = window.localStorage.getItem(name);
          if (typeof raw === 'string' && raw.trim()) {
            try {
              var parsed = JSON.parse(raw);
              if (typeof parsed === 'string' && parsed.trim()) return parsed.trim();
              if (parsed && typeof parsed.token === 'string' && parsed.token.trim()) return parsed.token.trim();
            } catch (e) {
              if (raw.length > 8 && raw.length < 400) return raw.trim();
            }
          }
        }
      }
    } catch (e) {}

    return null;
  }

  function findProfileId() {
    var candidates = [
      storageGet('account_profile'),
      storageGet('profile_id'),
      storageGet('profile')
    ];

    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (typeof c === 'number' || (typeof c === 'string' && /^\d+$/.test(c.trim()))) {
        return String(c).trim();
      }
      if (c && typeof c === 'object' && c.id) {
        return String(c.id);
      }
    }

    var account = storageGet('account');
    if (account && account.profile && account.profile.id) {
      return String(account.profile.id);
    }

    return null;
  }

  function getApiBase() {
    var customBase = storageGet('cub_api') || storageGet('api_cub') || storageGet('cub_mirror');
    if (typeof customBase === 'string' && /^https?:\/\//i.test(customBase.trim())) {
      var clean = customBase.trim().replace(/\/+$/, '');
      return /\/api$/i.test(clean) ? clean + '/' : clean + '/api/';
    }
    return API_BASE;
  }

  function cubRequest(path, options) {
    var token = findToken();
    if (!token) return Promise.reject(new Error('Token not found'));

    var headers = {
      'content-type': 'application/json',
      'token': token
    };

    var profileId = findProfileId();
    if (profileId) {
      headers['profile'] = profileId;
    }

    var url = getApiBase() + path.replace(/^\/+/, '');
    return fetch(url, Object.assign({ headers: headers }, options || {})).then(function (res) {
      return res.json();
    });
  }

  function getLocalFavoriteData() {
    var data = storageGet('favorite');
    return data && typeof data === 'object' ? data : null;
  }

  function removeLocalCard(listName, card) {
    var removed = false;
    try {
      if (window.Lampa && Lampa.Favorite) {
        var exists = typeof Lampa.Favorite.check === 'function' ? Boolean(Lampa.Favorite.check(listName, card)) : true;
        if (exists) {
          if (typeof Lampa.Favorite.remove === 'function') {
            Lampa.Favorite.remove(listName, card);
            removed = true;
          } else if (typeof Lampa.Favorite.toggle === 'function') {
            Lampa.Favorite.toggle(listName, card);
            removed = true;
          }
        }
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }
    return removed;
  }

  function notifyRemoved(card) {
    if (window.Lampa && Lampa.Noty && typeof Lampa.Noty.show === 'function') {
      var title = (card && (card.title || card.original_title || card.name)) || 'Фильм';
      Lampa.Noty.show('Убрано из Избранного: ' + title);
    }
  }

  function runLocalPass() {
    var favData = getLocalFavoriteData();
    if (!favData) return { historyIds: {}, removedCards: {} };

    var historyList = Array.isArray(favData.history) ? favData.history : [];
    var historyMovieIds = {};

    for (var i = 0; i < historyList.length; i++) {
      var hItem = historyList[i];
      if (isMovieCard(hItem)) {
        var hId = getId(hItem);
        if (hId) historyMovieIds[hId] = true;
      }
    }

    var lists = ['book', 'favorite'];
    var removedCards = {};

    for (var l = 0; l < lists.length; l++) {
      var listName = lists[l];
      var items = Array.isArray(favData[listName]) ? favData[listName] : [];

      for (var j = 0; j < items.length; j++) {
        var card = items[j];
        if (!isMovieCard(card)) continue;

        var id = getId(card);
        if (!id || !historyMovieIds[id]) continue;

        if (removeLocalCard(listName, card)) {
          removedCards[id] = card;
        }
      }
    }

    return { historyIds: historyMovieIds, removedCards: removedCards };
  }

  function parseCardData(entry) {
    if (!entry) return null;
    if (entry.card && typeof entry.card === 'object') return entry.card;
    if (typeof entry.data === 'string') {
      try {
        return JSON.parse(entry.data);
      } catch (e) {
        return null;
      }
    }
    return entry;
  }

  function runCubApiPass(alreadyRemovedIds) {
    if (!findToken()) return;

    Promise.all([
      cubRequest('history/list?type=movie&page=1', { method: 'GET' }),
      cubRequest('bookmarks/all?full=1', { method: 'GET' })
    ]).then(function (responses) {
      var histRes = responses[0];
      var bookRes = responses[1];

      var historyIds = {};
      var histItems = histRes && Array.isArray(histRes.history) ? histRes.history : [];
      for (var i = 0; i < histItems.length; i++) {
        var hEntry = histItems[i];
        var hCard = parseCardData(hEntry);
        var hType = hEntry.card_type || (hCard && (hCard.type || hCard.media_type));
        if (hType === 'tv' || (hCard && !isMovieCard(hCard))) continue;

        var hId = getId(hCard) || getId({ card_id: hEntry.card_id });
        if (hId) historyIds[hId] = true;
      }

      var bookmarks = bookRes && Array.isArray(bookRes.bookmarks)
        ? bookRes.bookmarks
        : (Array.isArray(bookRes) ? bookRes : []);

      var bookmarkIdsToRemove = [];
      var removedNow = {};

      for (var j = 0; j < bookmarks.length; j++) {
        var bm = bookmarks[j];
        if (!bm) continue;
        if (bm.type && bm.type !== 'book' && bm.type !== 'favorite') continue;

        var card = parseCardData(bm);
        var cardType = bm.card_type || (card && (card.type || card.media_type));
        if (cardType === 'tv' || (card && !isMovieCard(card))) continue;

        var id = getId(card) || getId({ card_id: bm.card_id });
        if (!id || !historyIds[id]) continue;

        if (bm.id !== undefined && bm.id !== null) {
          bookmarkIdsToRemove.push(bm.id);
        }

        if (!alreadyRemovedIds[id] && !removedNow[id]) {
          removedNow[id] = card || { id: id, title: bm.card_title || 'Фильм' };
          removeLocalCard(bm.type || 'book', removedNow[id]);
        }
      }

      if (bookmarkIdsToRemove.length > 0) {
        return cubRequest('bookmarks/remove', {
          method: 'POST',
          body: JSON.stringify({ list: bookmarkIdsToRemove })
        }).then(function () {
          return removedNow;
        });
      }

      return removedNow;
    }).then(function (removedNow) {
      if (!removedNow) return;
      var keys = Object.keys(removedNow);
      for (var k = 0; k < keys.length; k++) {
        notifyRemoved(removedNow[keys[k]]);
      }
    }).catch(function () {});
  }

  function runOnceAfterStart() {
    var localResult = runLocalPass();
    var keys = Object.keys(localResult.removedCards);
    for (var i = 0; i < keys.length; i++) {
      notifyRemoved(localResult.removedCards[keys[i]]);
    }
    runCubApiPass(localResult.removedCards);
  }

  function init() {
    setTimeout(runOnceAfterStart, 1000);
  }

  if (window.appready) {
    init();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (event) {
      if (event.type === 'ready') init();
    });
  } else {
    setTimeout(init, 1500);
  }
})();
