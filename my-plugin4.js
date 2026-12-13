(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var watchedMovieIds = {};
  var recentHistoryLimit = 25;

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;
    if (card.number_of_seasons || card.seasons || card.first_air_date) return false;

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getMovieId(card) {
    if (!card || card.id === undefined || card.id === null) return null;
    return String(card.id);
  }

  function getFavoriteStorage() {
    if (!window.Lampa || !Lampa.Storage || typeof Lampa.Storage.get !== 'function') {
      return null;
    }

    var data = Lampa.Storage.get('favorite');
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch (e) {
        return null;
      }
    }

    return data && typeof data === 'object' ? data : null;
  }

  function getHistoryList() {
    var favData = getFavoriteStorage();
    if (!favData || !Array.isArray(favData.history)) return [];
    return favData.history;
  }

  function removeFromFavorites(card) {
    if (!isMovieCard(card)) return;

    var id = getMovieId(card);
    if (!id) return;

    var key = 'movie_' + id;
    if (processedSessionKeys[key]) return;

    if (!window.Lampa || !Lampa.Favorite) return;

    try {
      var fav = Lampa.Favorite;
      var types = ['book', 'favorite'];
      var removed = false;

      for (var i = 0; i < types.length; i++) {
        var t = types[i];
        var exists = typeof fav.check === 'function' ? Boolean(fav.check(t, card)) : false;
        if (exists) {
          if (typeof fav.remove === 'function') {
            fav.remove(t, card);
            removed = true;
          } else if (typeof fav.toggle === 'function') {
            fav.toggle(t, card);
            removed = true;
          }
        }
      }

      processedSessionKeys[key] = true;

      if (removed && Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        var title = card.title || card.original_title || card.name || 'Фильм';
        Lampa.Noty.show('Убрано из Избранного: ' + title);
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }
  }

  function scanHistory() {
    var history = getHistoryList();
    if (!history.length) return;

    var limit = Math.min(history.length, recentHistoryLimit);
    for (var i = 0; i < limit; i++) {
      var item = history[i];
      if (!isMovieCard(item)) continue;

      var id = getMovieId(item);
      if (!id || watchedMovieIds[id]) continue;

      watchedMovieIds[id] = true;
      removeFromFavorites(item);
    }
  }

  function initPlugin() {
    scanHistory();

    if (window.Lampa && Lampa.Storage && Lampa.Storage.listener && typeof Lampa.Storage.listener.follow === 'function') {
      Lampa.Storage.listener.follow('change', function (event) {
        if (event && event.name === 'favorite') {
          scanHistory();
        }
      });
    }

    setInterval(scanHistory, 2000);
  }

  if (window.appready) {
    initPlugin();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (event) {
      if (event.type === 'ready') initPlugin();
    });
  } else {
    setTimeout(initPlugin, 1000);
  }
})();
