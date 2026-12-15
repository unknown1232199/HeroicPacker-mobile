# Remote update-dialog GIFs

This folder is reserved for the animated image shown inside the single update-available dialog.

## Add more GIFs

Edit [gifs.json](./gifs.json) and add direct GIF media URLs to the `gifs` array:

```json
{
  "gifs": [
    "https://media.tenor.com/example-one.gif",
    "https://media.tenor.com/example-two.gif"
  ]
}
```

The app's update dialog will choose one URL at random and display only that GIF. It will not render a gallery or multiple GIFs at once.

Use a direct media URL that ends in `.gif`, not a Tenor webpage/share URL. Keep the array empty until real URLs are added.

Changing this list is intended to be independent of APK builds. The runtime fetch and random-selection UI still needs to be connected to the updater implementation.
