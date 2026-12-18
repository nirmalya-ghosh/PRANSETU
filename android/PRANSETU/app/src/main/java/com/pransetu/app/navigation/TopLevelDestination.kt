package com.pransetu.app.navigation

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Person
import androidx.compose.ui.graphics.vector.ImageVector
import com.pransetu.app.R

enum class TopLevelDestination(
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    @StringRes val iconTextResId: Int,
    @StringRes val titleTextResId: Int,
    val route: String,
    val showBadge: Boolean = false
) {
    HOME(
        selectedIcon = Icons.Filled.Home,
        unselectedIcon = Icons.Outlined.Home,
        iconTextResId = R.string.nav_home,
        titleTextResId = R.string.nav_home,
        route = "home"
    ),
    MAP(
        selectedIcon = Icons.Filled.Map,
        unselectedIcon = Icons.Outlined.Map,
        iconTextResId = R.string.ps_map,
        titleTextResId = R.string.ps_map,
        route = "map",
        showBadge = false
    ),
    SOS(
        selectedIcon = Icons.Filled.Warning,
        unselectedIcon = Icons.Filled.Warning,
        iconTextResId = R.string.btn_sos,
        titleTextResId = R.string.btn_sos,
        route = "confirm_sos"
    ),
    FAMILY(
        selectedIcon = Icons.Filled.People,
        unselectedIcon = Icons.Outlined.People,
        iconTextResId = R.string.nav_family,
        titleTextResId = R.string.nav_family,
        route = "family_circle"
    ),
    ME(
        selectedIcon = Icons.Filled.Person,
        unselectedIcon = Icons.Outlined.Person,
        iconTextResId = R.string.nav_more,
        titleTextResId = R.string.nav_more,
        route = "me"
    )
}

