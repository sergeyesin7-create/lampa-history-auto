(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var FAVORITE_LISTS = [
    'book',
    'like',
    'wath',
    'look',
    'viewed',
    'scheduled',
    'continued',
    'thrown'
  ];
  var HISTORY_LIST = 'history';

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;
    if (card.number_of_seasons || card.seasons || card.first_air_date) return false;

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.original_title || card.release_date);
  }

  function getId(item) {
    if (!item || item.id === undefined || item.id === null) return null;
    return String(item.id);
  }

  function getFavoriteData() {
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

  function runOnceAfterStart() {
    if (!window.Lampa || !Lampa.Favorite) return;

    var favData = getFavoriteData();
    if (!favData) return;

    var historyList = Array.isArray(favData[HISTORY_LIST]) ? favData[HISTORY_LIST] : [];
    var historyMovieIds = {};

    for (var i = 0; i < historyList.length; i++) {
      var hItem = historyList[i];
      if (isMovieCard(hItem)) {
        var hId = getId(hItem);
        if (hId) historyMovieIds[hId] = true;
      }
    }

    var removedCards = {};

    for (var l = 0; l < FAVORITE_LISTS.length; l++) {
      var listName = FAVORITE_LISTS[l];
      var items = Array.isArray(favData[listName]) ? favData[listName] : [];

      for (var j = 0; j < items.length; j++) {
        var card = items[j];
        if (!isMovieCard(card)) continue;

        var id = getId(card);
        if (!id || !historyMovieIds[id]) continue;

        try {
          if (typeof Lampa.Favorite.remove === 'function') {
            Lampa.Favorite.remove(listName, card);
          } else if (typeof Lampa.Favorite.toggle === 'function') {
            Lampa.Favorite.toggle(listName, card);
          }
          removedCards[id] = card;
        } catch (e) {
          console.error('[UnfavoriteMoviePlugin]', e);
        }
      }
    }

    if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
      var ids = Object.keys(removedCards);
      for (var k = 0; k < ids.length; k++) {
        var removedCard = removedCards[ids[k]];
        var title = removedCard.title || removedCard.original_title || removedCard.name || 'Фильм';
        Lampa.Noty.show('Убрано из Избранного: ' + title);
      }
    }
  }

  function init() {
    setTimeout(runOnceAfterStart, 1000);
  }

  if (window.appready) {
    init();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (event) {
      if (event.type === 'ready') init();
    });
  } else {
    setTimeout(init, 1500);
  }
})();
