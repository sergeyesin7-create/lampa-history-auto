(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var lastCard = null;

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;

    // Сериалы не трогаем ни при каких условиях
    if (card.number_of_seasons || card.seasons || card.first_air_date) {
      return false;
    }

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.release_date);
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
      var inBook = typeof fav.check === 'function' ? fav.check('book', card) : false;
      var inFav = typeof fav.check === 'function' ? fav.check('favorite', card) : false;

      if (!inBook && !inFav) {
        processedSessionKeys[key] = true;
        return;
      }

      if (typeof fav.remove === 'function') {
        if (inBook) fav.remove('book', card);
        if (inFav) fav.remove('favorite', card);
      } else if (typeof fav.toggle === 'function') {
        if (inBook) fav.toggle('book', card);
        if (inFav) fav.toggle('favorite', card);
      }

      processedSessionKeys[key] = true;

      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        var title = card.title || card.name || 'Фильм';
        Lampa.Noty.show('Удалено из Избранного: ' + title);
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }
  }

  function extractCardFromPlayerData(data) {
    if (data && isMovieCard(data.card)) return data.card;
    if (data && isMovieCard(data.movie)) return data.movie;

    if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
      var act = Lampa.Activity.active();
      if (act && isMovieCard(act.card)) return act.card;
      if (act && act.activity && isMovieCard(act.activity.card)) return act.activity.card;
    }

    if (isMovieCard(lastCard)) return lastCard;

    return null;
  }

  function initPlugin() {
    if (window.Lampa && Lampa.Activity && Lampa.Activity.listener) {
      Lampa.Activity.listener.follow('full', function (event) {
        var card = event && (event.card || (event.data && event.data.movie));
        if (isMovieCard(card)) {
          lastCard = card;
        }
      });
    }

    if (!window.Lampa || !Lampa.Player || !Lampa.Player.listener) return;

    Lampa.Player.listener.follow('start', function (data) {
      var card = extractCardFromPlayerData(data);
      if (!isMovieCard(card)) return;

      setTimeout(function () {
        removeFromFavorites(card);
      }, 300);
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
