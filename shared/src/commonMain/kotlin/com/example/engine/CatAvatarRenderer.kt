package com.example.engine

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope

/** Pixel-grid parts shared by the main sprites, loft and scooter. All coordinates are in sprite pixels. */
object CatAvatarRenderer {
    fun drawTail(px: (Int, Int, Color) -> Unit, rect: (Int, Int, Int, Int, Color) -> Unit, look: AvatarLook, seated: Boolean, time: Float) {
        val c = look.catColors ?: return
        val outline = Color(c.outline)
        val fur = Color(c.fur)
        val shade = Color(c.shadow)
        val highlight = Color(c.highlight)
        val y = if (seated) 1 else 0
        val wag = if ((time * 1.8f).toInt() % 3 == 0) 1 else 0
        rect(3, 19 + y, 3, 2, outline)
        rect(2, 17 + y, 2, 3, outline)
        rect(1, 15 + y, 2, 3, outline)
        rect(0, 13 + y - wag, 2, 3, outline)
        rect(1, 12 + y - wag, 2, 1, outline)
        rect(3, 19 + y, 2, 1, fur)
        rect(2, 17 + y, 1, 2, fur)
        rect(1, 15 + y, 1, 2, fur)
        rect(0, 13 + y - wag, 1, 2, fur)
        px(1, 12 + y - wag, highlight)
        px(1, 18 + y, shade)
        px(2, 20 + y, shade)
    }

    fun headBase(px: (Int, Int, Color) -> Unit, rect: (Int, Int, Int, Int, Color) -> Unit, look: AvatarLook, seated: Boolean = false) {
        val c = look.catColors ?: return
        val dy = if (seated) 1 else 0
        fun r(x: Int, y: Int, w: Int, h: Int, color: Long) = rect(x, y + dy, w, h, Color(color))
        fun p(x: Int, y: Int, color: Long) = px(x, y + dy, Color(color))
        // Pointed ears (the outside stays dark so the white cat reads on pale backgrounds).
        r(4, 0, 1, 2, c.outline); r(5, 1, 2, 2, c.outline); r(4, 2, 3, 2, c.outline)
        r(13, 0, 1, 2, c.outline); r(11, 1, 2, 2, c.outline); r(11, 2, 3, 2, c.outline)
        r(5, 2, 2, 2, c.fur); r(11, 2, 2, 2, c.fur)
        p(5, 2, c.innerEar); p(6, 3, c.innerEar); p(12, 2, c.innerEar); p(11, 3, c.innerEar)
        p(4, 1, c.shadow); p(13, 1, c.shadow)
        // Outer silhouette, cheeks and chin.
        r(6, 3, 6, 1, c.outline); r(5, 4, 8, 1, c.outline); r(4, 5, 10, 5, c.outline)
        r(3, 7, 2, 2, c.outline); r(13, 7, 2, 2, c.outline)
        r(5, 10, 8, 1, c.outline); r(7, 11, 4, 1, c.outline)
        r(6, 4, 6, 1, c.fur); r(5, 5, 8, 4, c.fur); r(4, 7, 10, 2, c.fur)
        r(5, 9, 8, 1, c.fur); r(7, 10, 4, 1, c.fur)
        r(6, 5, 6, 1, c.highlight); r(5, 8, 1, 2, c.shadow); r(12, 8, 1, 2, c.shadow)
        p(8, 4, c.highlight); p(9, 4, c.fur); p(10, 4, c.highlight)
        r(7, 9, 4, 2, c.muzzle); r(8, 11, 2, 1, c.muzzle)
        // A small coat-specific forehead mark, not a human hair patch.
        p(8, 6, c.accent)
    }

    fun faceDetails(px: (Int, Int, Color) -> Unit, rect: (Int, Int, Int, Int, Color) -> Unit, look: AvatarLook, seated: Boolean = false, profile: Boolean = false) {
        val c = look.catColors ?: return
        val dy = if (seated) 1 else 0
        fun r(x: Int, y: Int, w: Int, h: Int, color: Long) = rect(x, y + dy, w, h, Color(color))
        fun p(x: Int, y: Int, color: Long) = px(x, y + dy, Color(color))
        if (profile) {
            r(11, 9, 3, 1, c.muzzle); p(13, 9, c.innerEar); p(14, 10, c.whisker); p(15, 9, c.whisker)
            p(15, 11, c.whisker); p(14, 11, c.whisker)
        } else {
            p(9, 9, c.innerEar)
            r(3, 9, 2, 1, c.whisker); r(13, 9, 2, 1, c.whisker)
            p(2, 10, c.whisker); p(3, 10, c.whisker); p(14, 10, c.whisker); p(15, 10, c.whisker)
        }
    }

    fun eyes(px: (Int, Int, Color) -> Unit, rect: (Int, Int, Int, Int, Color) -> Unit, look: AvatarLook, seated: Boolean = false, closed: Boolean = false, blinking: Boolean = false, surprised: Boolean = false, sleepy: Boolean = false, profile: Boolean = false) {
        val c = look.catColors ?: return
        val dy = if (seated) 1 else 0
        fun r(x: Int, y: Int, w: Int, h: Int, color: Long) = rect(x, y + dy, w, h, Color(color))
        fun p(x: Int, y: Int, color: Long) = px(x, y + dy, Color(color))
        fun eye(x: Int) {
            if (closed) {
                p(x, 8, c.outline); p(x + 1, 7, c.outline); p(x + 2, 8, c.outline)
            } else if (blinking || sleepy) {
                r(x, 8, 2, 1, c.outline)
                if (sleepy) p(x, 9, c.shadow)
            } else {
                r(x, 7, 2, if (surprised) 3 else 2, c.outline)
                r(x, 8, 2, if (surprised) 2 else 1, c.eye)
                p(x + 1, 8, c.outline)
                if (surprised) p(x + 1, 9, c.outline)
                p(x, 8, 0xFFFFFFFF)
            }
        }
        if (profile) eye(11) else { eye(7); eye(10) }
    }

    fun mouth(px: (Int, Int, Color) -> Unit, look: AvatarLook, seated: Boolean = false, profile: Boolean = false) {
        val c = look.catColors ?: return
        val dy = if (seated) 1 else 0
        val x = if (profile) 13 else 9
        px(x, 10 + dy, Color(c.outline))
        if (!profile) { px(x - 1, 11 + dy, Color(c.outline)); px(x + 1, 11 + dy, Color(c.outline)) }
    }

    /** Complete head for custom poses (sofa, scooter); main standing/sitting sprites use the same parts. */
    fun drawHead(scope: DrawScope, look: AvatarLook, centerX: Float, topY: Float, p: Float, flip: Boolean = false, closedEyes: Boolean = false, profile: Boolean = false) {
        if (!look.isCat) return
        val origin = centerX - 9f * p
        fun px(x: Int, y: Int, color: Color) {
            val xx = if (flip) 17 - x else x
            scope.drawRect(color, Offset(origin + xx * p, topY + y * p), Size(p, p))
        }
        fun rect(x: Int, y: Int, w: Int, h: Int, color: Color) {
            val xx = if (flip) 17 - (x + w - 1) else x
            scope.drawRect(color, Offset(origin + xx * p, topY + y * p), Size(w * p, h * p))
        }
        headBase(::px, ::rect, look)
        faceDetails(::px, ::rect, look, profile = profile)
        eyes(::px, ::rect, look, closed = closedEyes, profile = profile)
        mouth(::px, look, profile = profile)
    }
}
