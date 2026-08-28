# FOOD DESK App Icon Setup Guide

## Required Icon Files

To complete the app icon setup, please place the following files in this `assets/` folder:

### 1. **icon.png** (Required)
- **Size**: 256x256 pixels or larger
- **Format**: PNG with transparency
- **Usage**: App window icon and macOS/Linux icons
- **How to create**: Convert your app icon to PNG format

### 2. **icon.ico** (Required for Windows)
- **Size**: Multiple sizes embedded (16x16, 32x32, 48x48, 256x256)
- **Format**: ICO format
- **Usage**: Windows executable icon and taskbar
- **How to create**: Use online converters or tools like:
  - https://convertico.com/
  - https://www.icoconverter.com/
  - GIMP with ICO plugin

### 3. **header.bmp** (Optional - for installer)
- **Size**: 150x58 pixels
- **Format**: BMP
- **Usage**: Installer header image
- **How to create**: Resize your app icon to these dimensions

### 4. **sidebar.bmp** (Optional - for installer)
- **Size**: 164x314 pixels
- **Format**: BMP
- **Usage**: Installer sidebar image
- **How to create**: Create a branded sidebar image

## Quick Setup Steps

1. **Convert your app icon to required formats:**
   - Use online tools or image editing software
   - Ensure high quality for professional appearance

2. **Place files in this folder:**
   ```
   assets/
   ├── icon.png       ← Your PNG icon (256x256+)
   ├── icon.ico       ← Your ICO icon (multi-size)
   ├── header.bmp     ← Optional installer header
   ├── sidebar.bmp    ← Optional installer sidebar
   └── README.md      ← This file
   ```

3. **Build the application:**
   ```bash
   npm run build
   ```

## Online Conversion Tools

### PNG to ICO:
- https://convertico.com/
- https://www.icoconverter.com/
- https://icoconvert.com/

### Image Resizing:
- https://www.resizepixel.com/
- https://www.iloveimg.com/resize-image

## Important Notes

- **Icon Quality**: Use high-resolution source images for best results
- **Transparency**: PNG should support transparency for clean edges
- **Color Scheme**: Match your brand colors (FOOD DESK orange accent)
- **Testing**: Test the icon at different sizes to ensure readability

## Current Configuration

The application is configured to use:
- **App Icon**: `assets/icon.png` (for window icon)
- **Windows Icon**: `assets/icon.ico` (for executable and installer)
- **Installer Icons**: Both installer and uninstaller will use `icon.ico`

## Need Help?

If you need assistance with icon creation:
- Contact: +923314541452
- Software developed by FOOD DESK
- 👨‍🍳 𝓐𝓡