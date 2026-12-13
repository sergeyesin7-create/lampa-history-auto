(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var lastMovieCard = null;
  var myTorrentsSnapshot = null;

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

  function getCurrentMovieCard() {
    if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
      var act = Lampa.Activity.active();
      var candidates = [
        act && act.card,
        act && act.activity && act.activity.card,
        act && act.params && act.params.card,
        act && act.params && act.params.movie,
        lastMovieCard
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (isMovieCard(candidates[i])) {
          lastMovieCard = candidates[i];
          return candidates[i];
        }
      }
    }

    return isMovieCard(lastMovieCard) ? lastMovieCard : null;
  }

  function readTorrentsState() {
    try {
      var keys = ['torrents', 'my_torrents', 'torrents_history', 'torrent_list'];
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
        for (var i = 0; i < keys.length; i++) {
          var val = Lampa.Storage.get(keys[i]);
          if (val && typeof val === 'object') {
            return keys[i] + ':' + JSON.stringify(val).length + ':' + JSON.stringify(val).slice(-120);
          }
        }
      }
    } catch (e) {}
    return '';
  }

  function isMyTorrentsScreen() {
    if (!window.Lampa || !Lampa.Activity || typeof Lampa.Activity.active !== 'function') return false;
    var act = Lampa.Activity.active();
    var title = (act && (act.title || (act.activity && act.activity.title))) || '';
    var comp = (act && (act.component || (act.activity && act.activity.component))) || '';
    return /мои торренты|my torrents|mytorrents/i.test(String(title) + ' ' + String(comp));
  }

  function checkMyTorrentsTrigger() {
    var snap = readTorrentsState();
    var changed = false;

    if (snap) {
      if (myTorrentsSnapshot !== null && snap !== myTorrentsSnapshot) {
        changed = true;
      }
      myTorrentsSnapshot = snap;
    }

    if (changed || isMyTorrentsScreen()) {
      var card = getCurrentMovieCard();
      if (isMovieCard(card)) {
        removeFromFavorites(card);
      }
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

      Lampa.Activity.listener.follow('start', function () {
        checkMyTorrentsTrigger();
      });
    }

    myTorrentsSnapshot = readTorrentsState();
    setInterval(checkMyTorrentsTrigger, 2000);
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
