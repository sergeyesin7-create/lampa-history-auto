(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedMovieIds = {};

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;

    // Сериалы строго исключаем
    if (card.number_of_seasons || card.seasons || card.first_air_date) {
      return false;
    }

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getMovieId(card) {
    if (!card || !card.id) return null;
    return String(card.id);
  }

  function removeMovieFromFavorites(card) {
    if (!isMovieCard(card)) return;

    var id = getMovieId(card);
    if (!id || processedMovieIds[id]) return;

    if (!window.Lampa || !Lampa.Favorite) return;

    try {
      var fav = Lampa.Favorite;
      var removed = false;
      var lists = ['book', 'favorite'];

      for (var i = 0; i < lists.length; i++) {
        var listName = lists[i];
        var exists = typeof fav.check === 'function' ? fav.check(listName, card) : false;
        if (exists) {
          if (typeof fav.remove === 'function') {
            fav.remove(listName, card);
            removed = true;
          } else if (typeof fav.toggle === 'function') {
            fav.toggle(listName, card);
            removed = true;
          }
        }
      }

      processedMovieIds[id] = true;

      if (removed && Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        var title = card.title || card.original_title || card.name || 'Фильм';
        Lampa.Noty.show('Убрано из Избранного: ' + title);
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }
  }

  function scanHistory() {
    if (!window.Lampa || !Lampa.Storage || typeof Lampa.Storage.get !== 'function') return;

    try {
      var favData = Lampa.Storage.get('favorite');
      if (!favData || !Array.isArray(favData.history)) return;

      for (var i = 0; i < favData.history.length; i++) {
        var item = favData.history[i];
        if (!isMovieCard(item)) continue;

        var id = getMovieId(item);
        if (!id || processedMovieIds[id]) continue;

        var inFav = false;
        if (window.Lampa.Favorite && typeof Lampa.Favorite.check === 'function') {
          inFav = Lampa.Favorite.check('book', item) || Lampa.Favorite.check('favorite', item);
        } else {
          inFav = true;
        }

        if (inFav) {
          removeMovieFromFavorites(item);
        } else {
          processedMovieIds[id] = true;
        }
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }
  }

  function initPlugin() {
    scanHistory();

    if (window.Lampa && Lampa.Listener) {
      Lampa.Listener.follow('favorite', function () {
        scanHistory();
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
