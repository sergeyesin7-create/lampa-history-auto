(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var watchedMovieIds = {};
  var lastMovieCard = null;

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

  function isMovieInHistory(card) {
    var id = getMovieId(card);
    if (!id) return false;

    try {
      if (window.Lampa && Lampa.Favorite && typeof Lampa.Favorite.check === 'function') {
        if (Lampa.Favorite.check('history', card)) return true;
      }

      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
        var hist = Lampa.Storage.get('favorite');
        if (hist && hist.history && Array.isArray(hist.history)) {
          for (var i = 0; i < hist.history.length; i++) {
            var item = hist.history[i];
            if (item && String(item.id) === id && (!item.number_of_seasons && item.type !== 'tv')) {
              return true;
            }
          }
        }
      }
    } catch (e) {}

    return false;
  }

  function trackCurrentCard() {
    if (!window.Lampa || !Lampa.Activity || typeof Lampa.Activity.active !== 'function') return;
    var act = Lampa.Activity.active();
    var candidates = [
      act && act.card,
      act && act.activity && act.activity.card,
      act && act.params && act.params.card,
      act && act.params && act.params.movie
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (isMovieCard(candidates[i])) {
        lastMovieCard = candidates[i];
        return;
      }
    }
  }

  function pollHistoryForActiveMovie() {
    trackCurrentCard();
    if (!isMovieCard(lastMovieCard)) return;

    var id = getMovieId(lastMovieCard);
    if (!id || watchedMovieIds[id]) return;

    if (isMovieInHistory(lastMovieCard)) {
      watchedMovieIds[id] = true;
      removeFromFavorites(lastMovieCard);
    }
  }

  function initPlugin() {
    if (window.Lampa && Lampa.Activity && Lampa.Activity.listener) {
      Lampa.Activity.listener.follow('full', function (event) {
        var card = event && (event.card || (event.data && event.data.movie));
        if (isMovieCard(card)) {
          lastMovieCard = card;
        }
      });
    }

    setInterval(pollHistoryForActiveMovie, 2000);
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
