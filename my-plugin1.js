(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var lastMovieCard = null;

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;
    if (card.number_of_seasons || card.seasons || card.first_air_date) return false;

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getCardKey(card) {
    if (!card || !card.id) return null;
    return 'movie_' + String(card.id);
  }

  function removeFromFavorites(card) {
    if (!isMovieCard(card)) return;

    var key = getCardKey(card);
    if (!key || processedSessionKeys[key]) return;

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

  function resolveMovieCard(event) {
    var candidates = [
      event && event.card,
      event && event.data && event.data.movie,
      event && event.params && event.params.card,
      lastMovieCard
    ];

    if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
      var act = Lampa.Activity.active();
      candidates.push(
        act && act.card,
        act && act.activity && act.activity.card,
        act && act.params && act.params.card,
        act && act.params && act.params.movie
      );
    }

    for (var i = 0; i < candidates.length; i++) {
      if (isMovieCard(candidates[i])) {
        lastMovieCard = candidates[i];
        return candidates[i];
      }
    }

    return null;
  }

  function initPlugin() {
    if (!window.Lampa || !Lampa.Listener) return;

    if (Lampa.Activity && Lampa.Activity.listener) {
      Lampa.Activity.listener.follow('full', function (event) {
        var card = event && (event.card || (event.data && event.data.movie));
        if (isMovieCard(card)) {
          lastMovieCard = card;
        }
      });
    }

    Lampa.Listener.follow('torrent', function (event) {
      if (!event || event.type !== 'onenter') return;

      var card = resolveMovieCard(event);
      if (isMovieCard(card)) {
        removeFromFavorites(card);
      }
    });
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
