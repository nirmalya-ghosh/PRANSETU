package com.pransetu.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer

// Visual transforms only. Compose respects the system animator duration scale.
@Composable
internal fun Modifier.selectionLift(selected: Boolean): Modifier {
    val fraction = animateFloatAsState(if (selected) 1f else 0f, tween(170), label = "Selected tab")
    return graphicsLayer {
        scaleX = 1f + fraction.value * 0.09f
        scaleY = scaleX
        translationY = -size.height * 0.055f * fraction.value
    }
}

@Composable
internal fun Modifier.pressFeedback(source: MutableInteractionSource): Modifier {
    val pressed = source.collectIsPressedAsState()
    val scale = animateFloatAsState(if (pressed.value) 0.965f else 1f,
        tween(if (pressed.value) 80 else 150), label = "Dashboard tile")
    return graphicsLayer { scaleX = scale.value; scaleY = scale.value }
}

@Composable
internal fun Modifier.welcomeReveal(): Modifier {
    val reveal = remember { Animatable(0f) }
    LaunchedEffect(reveal) { reveal.animateTo(1f, tween(300)) }
    return graphicsLayer {
        alpha = reveal.value
        scaleX = 0.84f + 0.16f * reveal.value
        scaleY = scaleX
        translationY = size.height * 0.2f * (1f - reveal.value)
    }
}

@Composable
internal fun Modifier.numberFeedback(count: Int): Modifier {
    val scale = remember { Animatable(1f) }
    val initial = remember { androidx.compose.runtime.mutableIntStateOf(count) }
    LaunchedEffect(count) {
        if (initial.intValue != count) {
            initial.intValue = count
            scale.snapTo(1.12f)
            scale.animateTo(1f, tween(160))
        }
    }
    return graphicsLayer { scaleX = scale.value; scaleY = scale.value }
}
