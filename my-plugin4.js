(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var watchedMovieIds = {};

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;
    if (card.number_of_seasons || card.seasons || card.first_air_date) return false;

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getMovieId(card) {
    if (!card || !card.id) return null;
    return String(card.id);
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
        var exists = typeof fav.check === 'function' ? fav.check(t, card) : false;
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

  function getHistoryMovies() {
    var result = [];
    var seenIds = {};

    try {
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
        var hist = Lampa.Storage.get('favorite');
        if (typeof hist === 'string') {
          try {
            hist = JSON.parse(hist);
          } catch (e) {}
        }

        if (hist && Array.isArray(hist.history)) {
          for (var i = 0; i < hist.history.length; i++) {
            var item = hist.history[i];
            if (item && isMovieCard(item)) {
              var id = getMovieId(item);
              if (id && !seenIds[id]) {
                seenIds[id] = true;
                result.push(item);
              }
            }
          }
        }
      }

      if (window.Lampa && Lampa.Favorite && typeof Lampa.Favorite.check === 'function') {
        for (var j = 0; j < result.length; j++) {
          var card = result[j];
          if (!Lampa.Favorite.check('history', card)) {
            result.splice(j, 1);
            j--;
          }
        }
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }

    return result;
  }

  function runStartupCheck() {
    var movies = getHistoryMovies();
    for (var i = 0; i < movies.length; i++) {
      var card = movies[i];
      var id = getMovieId(card);
      if (!id || watchedMovieIds[id]) continue;

      watchedMovieIds[id] = true;
      removeFromFavorites(card);
    }
  }

  function initPlugin() {
    runStartupCheck();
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
