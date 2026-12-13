(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var watchedMovieIds = {};
  var lastMovieCard = null;
  var enteredTorrentsOrPlayContext = false;
  var contextEnteredAt = 0;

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

  function updateContextState() {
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
        var nextId = getMovieId(candidates[i]);
        var prevId = getMovieId(lastMovieCard);
        lastMovieCard = candidates[i];
        // При открытии новой карточки сбрасываем флаг перехода в торренты/просмотр
        if (nextId !== prevId) {
          enteredTorrentsOrPlayContext = false;
          contextEnteredAt = 0;
        }
        break;
      }
    }

    var comp = (act && (act.component || (act.activity && act.activity.component))) || '';
    var title = (act && (act.title || (act.activity && act.activity.title))) || '';
    var combined = String(comp) + ' ' + String(title);

    if (/torrent|parser|jac|player|video/i.test(combined)) {
      if (!enteredTorrentsOrPlayContext) {
        enteredTorrentsOrPlayContext = true;
        contextEnteredAt = Date.now();
      }
    }
  }

  function pollHistoryForActiveMovie() {
    updateContextState();

    // Не удаляем при простом нахождении на карточке фильма, пока не перешли дальше
    if (!enteredTorrentsOrPlayContext) return;

    // Небольшая пауза после входа в раздел/активность, чтобы не дёргать мгновенно
    if (Date.now() - contextEnteredAt < 1500) return;

    if (!isMovieCard(lastMovieCard)) return;

    var id = getMovieId(lastMovieCard);
    if (!id || watchedMovieIds[id]) return;

    if (isMovieInHistory(lastMovieCard)) {
      watchedMovieIds[id] = true;
      setTimeout(function () {
        removeFromFavorites(lastMovieCard);
      }, 500);
    }
  }

  function initPlugin() {
    if (window.Lampa && Lampa.Activity && Lampa.Activity.listener) {
      Lampa.Activity.listener.follow('full', function (event) {
        var card = event && (event.card || (event.data && event.data.movie));
        if (isMovieCard(card)) {
          var nextId = getMovieId(card);
          var prevId = getMovieId(lastMovieCard);
          lastMovieCard = card;
          if (nextId !== prevId) {
            enteredTorrentsOrPlayContext = false;
            contextEnteredAt = 0;
          }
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
