(function () {
  "use strict";
  const VB = window.VB;

  const animations = {
    idle: { row: 0, frames: 6, fps: 5 },
    walk: { row: 1, frames: 8, fps: 10 },
    run: { row: 2, frames: 8, fps: 14 },
    shoot: { row: 3, frames: 6, fps: 18 },
    reload: { row: 4, frames: 6, fps: 9 },
    dash: { row: 5, frames: 6, fps: 16 },
    damage: { row: 6, frames: 3, fps: 10 },
    death: { row: 7, frames: 7, fps: 8 },
  };
  const weaponSkins = {
    "neon-pulse": {
      name: "Neon Pulse",
      rarity: "Rare",
      color: "#20dfff",
      projectile: "assets/weapons/neon-pulse-projectile.png",
      muzzle: "assets/weapons/neon-pulse-muzzle.png",
      image: "assets/weapons/neon-pulse.png",
    },
    hellfire: {
      name: "Hellfire",
      rarity: "Epic",
      color: "#ff493d",
      projectile: "assets/weapons/hellfire-projectile.png",
      muzzle: "assets/weapons/hellfire-muzzle.png",
      image: "assets/weapons/hellfire.png",
    },
    thunderstrike: {
      name: "Thunderstrike",
      rarity: "Legendary",
      color: "#46adff",
      projectile: "assets/weapons/thunderstrike-projectile.png",
      muzzle: "assets/weapons/thunderstrike-muzzle.png",
      image: "assets/weapons/thunderstrike.png",
    },
    "nova-king": {
      name: "Nova King",
      rarity: "Mythic",
      color: "#ffd85c",
      projectile: "assets/weapons/nova-king-projectile.png",
      muzzle: "assets/weapons/nova-king-muzzle.png",
      image: "assets/weapons/nova-king.png",
    },
  };
  const sources = {
    cyberPhantom: "assets/sprites/cyber-phantom.png",
  };
  Object.values(weaponSkins).forEach((skin) => {
    sources[skin.image] = skin.image;
    sources[skin.muzzle] = skin.muzzle;
    sources[skin.projectile] = skin.projectile;
  });

  const images = Object.create(null);
  Object.entries(sources).forEach(([key, source]) => {
    const image = new Image();
    images[key] = image;
    image.onload = function () {
      image.loaded = true;
    };
    image.onerror = function () {
      console.error("VOIDBREAK asset failed to load: " + source);
    };
    image.src = source;
  });

  VB.ASSETS = {
    animations,
    weaponSkins,
    images,
    player: images.cyberPhantom,
    drawPlayer(ctx, player, time) {
      const image = images.cyberPhantom;
      const spec = animations[player.animationState] || animations.idle;
      if (!image || !image.loaded || image.naturalWidth < 512 || image.naturalHeight < 512) {
        return false;
      }
      const frame = Math.min(spec.frames - 1, Math.floor(time * spec.fps) % spec.frames);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, frame * 64, spec.row * 64, 64, 64, -32, -32, 64, 64);
      return true;
    },
    weapon(id) {
      return weaponSkins[id] || null;
    },
    drawWeapon(ctx, id, firing, time) {
      const skin = weaponSkins[id];
      const image = skin && images[skin.image];
      if (!image || !image.loaded) return false;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, 40, 15);

      const muzzle = images[skin.muzzle];
      if (firing && muzzle && muzzle.loaded) {
        const frame = Math.floor(time * 24) % 4;
        ctx.drawImage(muzzle, frame * 24, 0, 24, 24, 32, -5, 15, 15);
      }
      return true;
    },
    drawProjectile(ctx, id) {
      const skin = weaponSkins[id];
      const image = skin && images[skin.projectile];
      if (!image || !image.loaded) return false;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, -8, -8, 16, 16);
      return true;
    },
  };
})();
