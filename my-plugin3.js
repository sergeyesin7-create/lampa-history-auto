(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedMovieIds = {};
  var currentMovieCard = null;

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

  function removeMovieFromFavorite(card) {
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

  function pickMovieCard(eventData) {
    var candidates = [
      eventData && eventData.card,
      eventData && eventData.movie,
      eventData && eventData.object && eventData.object.card,
      eventData && eventData.params && eventData.params.card,
      currentMovieCard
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
        currentMovieCard = candidates[i];
        return candidates[i];
      }
    }

    return null;
  }

  function onWatchAction(eventData) {
    var card = pickMovieCard(eventData);
    if (!isMovieCard(card)) return;

    setTimeout(function () {
      removeMovieFromFavorite(card);
    }, 200);
  }

  function initPlugin() {
    if (!window.Lampa) return;

    if (Lampa.Activity && Lampa.Activity.listener) {
      Lampa.Activity.listener.follow('full', function (event) {
        var card = event && (event.card || (event.data && event.data.movie));
        if (isMovieCard(card)) {
          currentMovieCard = card;
        }
      });
    }

    if (Lampa.Listener) {
      Lampa.Listener.follow('torrent', function (event) {
        if (event && (event.type === 'onenter' || event.type === 'start' || event.type === 'play')) {
          onWatchAction(event);
        }
      });
    }

    if (Lampa.Player && Lampa.Player.listener) {
      Lampa.Player.listener.follow('start', function (data) {
        onWatchAction(data);
      });
    }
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
