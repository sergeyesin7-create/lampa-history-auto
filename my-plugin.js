(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;

    // Явный признак сериала
    if (card.number_of_seasons || card.seasons || card.first_air_date) {
      return false;
    }

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    // Фолбэк: у фильмов чаще есть title и release_date
    return Boolean(card.title || card.release_date);
  }

  function getCardKey(card) {
    if (!card || !card.id) return null;
    return 'movie_' + String(card.id);
  }

  function removeFromFavorites(card) {
    var key = getCardKey(card);
    if (!key || processedSessionKeys[key]) return;

    if (!window.Lampa || !Lampa.Favorite) return;

    try {
      // Проверяем наличие в избранном / закладках (в Lampa раздел «Избранное» обычно соответствует 'book' или 'favorite')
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
    if (!data) return null;
    if (data.card) return data.card;
    if (data.movie) return data.movie;

    // Пробуем взять карточку из активной сцены / истории навигации Lampa
    if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
      var act = Lampa.Activity.active();
      if (act && act.card) return act.card;
      if (act && act.activity && act.activity.card) return act.activity.card;
    }

    return null;
  }

  function initPlugin() {
    if (!window.Lampa || !Lampa.Player || !Lampa.Player.listener) return;

    Lampa.Player.listener.follow('start', function (data) {
      var card = extractCardFromPlayerData(data);
      if (!isMovieCard(card)) return;

      // Небольшая задержка, чтобы плеер и штатная фиксация запуска/истории отработали первыми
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
